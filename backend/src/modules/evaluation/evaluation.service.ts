import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { InjectQueue } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { Model, Types } from 'mongoose';
import { EvaluationDataset, EvaluationRun, type EvaluationDatasetDocument, type EvaluationRunDocument } from './evaluation.schema.js';
import { CreateEvaluationDatasetDto, ReviewEvaluationDto, StartEvaluationDto } from './evaluation.dto.js';
import { PermissionsService } from '../permissions/permissions.service.js';
import { DocumentsService } from '../documents/documents.service.js';
import { ChatService } from '../chat/chat.service.js';
import { User, type UserDocument } from '../users/user.schema.js';
import { AuditService } from '../audit/audit.service.js';
import type { AuthenticatedUser } from '../../common/decorators.js';

@Injectable()
export class EvaluationService {
  constructor(
    @InjectModel(EvaluationDataset.name) private readonly datasets: Model<EvaluationDatasetDocument>,
    @InjectModel(EvaluationRun.name) private readonly runs: Model<EvaluationRunDocument>,
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    @InjectQueue('evaluation-runs') private readonly queue: Queue,
    private readonly permissions: PermissionsService,
    private readonly documents: DocumentsService,
    private readonly chat: ChatService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
  ) {}

  async createDataset(user: AuthenticatedUser, body: CreateEvaluationDatasetDto): Promise<Record<string, unknown>> {
    await this.permissions.assertWorkspaceAccess(user, body.workspaceId, true);
    const sourceIds = Array.from(new Set(body.items.flatMap((item) => [...item.expectedDocumentIds, ...item.expectedCitations.map((citation) => citation.documentId)])));
    if (sourceIds.length) await this.documents.accessibleIds(user, body.workspaceId, sourceIds);
    const dataset = await this.datasets.create({
      workspaceId: new Types.ObjectId(body.workspaceId),
      name: body.name.trim(),
      description: body.description.trim(),
      createdBy: new Types.ObjectId(user.id),
      items: body.items.map((item) => ({
        question: item.question.trim(),
        expectedAnswer: item.expectedAnswer.trim(),
        expectedDocumentIds: item.expectedDocumentIds.map((id) => new Types.ObjectId(id)),
        expectedCitations: item.expectedCitations.map((citation) => ({ documentId: new Types.ObjectId(citation.documentId), page: citation.page })),
      })),
    });
    await this.audit.record({ user, workspaceId: body.workspaceId, action: 'evaluation.dataset_created', resourceType: 'evaluation_dataset', resourceId: String(dataset._id), metadata: { itemCount: body.items.length } });
    return { dataset: dataset.toObject() };
  }

  async listDatasets(user: AuthenticatedUser, workspaceId: string): Promise<Record<string, unknown>> {
    await this.permissions.assertWorkspaceAccess(user, workspaceId);
    const items = await this.datasets.find({ workspaceId }).select('name description items createdBy createdAt updatedAt').sort({ updatedAt: -1 }).lean();
    return { items: items.map((item) => ({ ...item, items: item.items.map((question) => ({ question: question.question, expectedAnswer: question.expectedAnswer })) })) };
  }

  async startRun(user: AuthenticatedUser, body: StartEvaluationDto): Promise<{ runId: string; status: string }> {
    if (!Types.ObjectId.isValid(body.datasetId)) throw new NotFoundException({ errorCode: 'EVALUATION_DATASET_NOT_FOUND', message: 'Dataset evaluasi tidak ditemukan.' });
    const dataset = await this.datasets.findById(body.datasetId);
    if (!dataset) throw new NotFoundException({ errorCode: 'EVALUATION_DATASET_NOT_FOUND', message: 'Dataset evaluasi tidak ditemukan.' });
    await this.permissions.assertWorkspaceAccess(user, String(dataset.workspaceId), true);
    if (dataset.items.length > 50) throw new ForbiddenException({ errorCode: 'EVALUATION_RUN_SIZE_LIMIT', message: 'Satu run dibatasi hingga 50 pertanyaan.' });
    const expectedIds = Array.from(new Set(dataset.items.flatMap((item) => item.expectedDocumentIds.map(String))));
    if (expectedIds.length) await this.documents.accessibleIds(user, String(dataset.workspaceId), expectedIds);
    const run = await this.runs.create({
      datasetId: dataset._id,
      workspaceId: dataset.workspaceId,
      createdBy: new Types.ObjectId(user.id),
      status: 'QUEUED',
      configuration: { topK: body.configuration.topK, minimumRelevanceScore: body.configuration.minimumRelevanceScore, maxContextChars: body.configuration.maxContextChars },
      parserVersion: 'pending',
      chunkerVersion: 'pending',
      embeddingModel: 'pending',
      retrievalConfig: { ...body.configuration },
      reranker: 'lexical-v1',
      llmProvider: null,
      llmModel: null,
      metrics: {},
      tokenUsage: { inputTokens: 0, outputTokens: 0 },
      latency: { totalMs: 0, averageMs: 0 },
      results: [],
      humanReviewStatus: 'PENDING',
    } as Partial<EvaluationRun>);
    await this.queue.add('run', { runId: String(run._id) }, { jobId: `evaluation-${run._id}`, attempts: 1, removeOnComplete: 200, removeOnFail: 500 });
    await this.audit.record({ user, workspaceId: String(dataset.workspaceId), action: 'evaluation.run_queued', resourceType: 'evaluation_run', resourceId: String(run._id), metadata: { questionCount: dataset.items.length } });
    return { runId: String(run._id), status: run.status };
  }

  async process(runId: string): Promise<void> {
    const run = await this.runs.findById(runId);
    if (!run || run.status === 'COMPLETED') return;
    const dataset = await this.datasets.findById(run.datasetId);
    if (!dataset) throw new Error('EVALUATION_DATASET_NOT_FOUND');
    const owner = await this.users.findById(run.createdBy).lean();
    if (!owner) throw new Error('EVALUATION_OWNER_NOT_FOUND');
    const user: AuthenticatedUser = { id: String(owner._id), email: owner.email, name: owner.name, role: owner.role, sessionId: 'background-evaluation', sessionTokenHash: '' };
    run.status = 'RUNNING';
    await run.save();
    const resultRows: Array<Record<string, unknown>> = [];
    let inputTokens = 0;
    let outputTokens = 0;
    let totalLatency = 0;
    try {
      for (const [index, item] of dataset.items.entries()) {
        const answer = await this.chat.ask(user, {
          workspaceId: String(dataset.workspaceId),
          question: item.question,
          filters: {},
          responseMode: 'detailed',
        }, {
          persist: false,
          includeRetrievalDiagnostics: true,
          topK: Number(run.configuration.topK ?? 8),
          minimumRelevanceScore: Number(run.configuration.minimumRelevanceScore ?? 0.12),
          maxContextChars: Number(run.configuration.maxContextChars ?? 12000),
        });
        const citations = Array.isArray(answer.citations) ? answer.citations as Array<{ documentId: string; page: number }> : [];
        const expectedDocs = new Set(item.expectedDocumentIds.map(String));
        const expectedCitations = new Set(item.expectedCitations.map((citation) => `${citation.documentId}:${citation.page}`));
        const relevantDocs = new Set([...expectedDocs, ...item.expectedCitations.map((citation) => String(citation.documentId))]);
        const diagnostics = answer.retrievalDiagnostics as { retrievedDocumentIds?: string[] } | undefined;
        const retrievedDocs = new Set(diagnostics?.retrievedDocumentIds ?? []);
        const relevantHits = [...retrievedDocs].filter((documentId) => relevantDocs.has(documentId)).length;
        const correctCitations = citations.filter((citation) => expectedCitations.size ? expectedCitations.has(`${citation.documentId}:${citation.page}`) : relevantDocs.has(citation.documentId)).length;
        const answerTokenF1 = item.expectedAnswer ? lexicalF1(item.expectedAnswer, String(answer.answer ?? '')) : null;
        const retrievalPrecision = relevantDocs.size ? (retrievedDocs.size ? relevantHits / retrievedDocs.size : 0) : null;
        const retrievalRecall = relevantDocs.size ? relevantHits / relevantDocs.size : null;
        const citationPrecision = relevantDocs.size ? (citations.length ? correctCitations / citations.length : 0) : null;
        resultRows.push({ itemIndex: index, question: item.question, expectedAnswer: item.expectedAnswer, answer: answer.answer, citations, retrievedDocumentIds: [...retrievedDocs], metrics: { answerTokenF1, retrievalPrecision, retrievalRecall, citationPrecision, faithfulness: null }, latencyMs: answer.latencyMs });
        inputTokens += Number((answer.usage as { inputTokens?: number })?.inputTokens ?? 0);
        outputTokens += Number((answer.usage as { outputTokens?: number })?.outputTokens ?? 0);
        totalLatency += Number(answer.latencyMs ?? 0);
      }
      const average = (metric: string): number | null => mean(resultRows.map((item) => (item.metrics as Record<string, number | null>)[metric]));
      const allExpectedDocs = Array.from(new Set(dataset.items.flatMap((item) => item.expectedDocumentIds.map(String))));
      const versions = await this.documents.getReadyDocuments(allExpectedDocs);
      run.parserVersion = Array.from(new Set(versions.map((document) => document.parserVersion ?? 'unknown'))).join(', ') || 'workspace-current';
      run.chunkerVersion = Array.from(new Set(versions.map((document) => document.chunkerVersion ?? 'unknown'))).join(', ') || 'workspace-current';
      const embeddingProvider = this.config.get<'ollama' | 'gemini'>('EMBEDDING_PROVIDER', 'ollama');
      run.embeddingModel = Array.from(new Set(versions.map((document) => document.embeddingModel ?? 'unknown'))).join(', ') || (embeddingProvider === 'gemini' ? this.config.get<string>('GEMINI_EMBEDDING_MODEL', 'configured') : this.config.get<string>('EMBEDDING_MODEL', 'configured'));
      run.reranker = String(run.configuration.reranker ?? 'lexical-v1');
      const llmProvider = this.config.get<'ollama' | 'gemini'>('LLM_PROVIDER', 'ollama');
      run.llmProvider = llmProvider;
      run.llmModel = llmProvider === 'gemini' ? this.config.get<string>('GEMINI_MODEL', 'configured') : this.config.get<string>('LLM_MODEL', 'configured');
      run.retrievalConfig = {
        ...run.configuration,
        embeddingProvider,
        embeddingModel: run.embeddingModel,
        minimumRelevanceScore: Number(run.configuration.minimumRelevanceScore ?? this.config.get<number>('RAG_MIN_RELEVANCE_SCORE', 0.12)),
        reranker: run.reranker,
      };
      run.metrics = {
        answerTokenF1: average('answerTokenF1'),
        retrievalPrecision: average('retrievalPrecision'),
        retrievalRecall: average('retrievalRecall'),
        citationPrecision: average('citationPrecision'),
        faithfulness: null,
      };
      run.tokenUsage = { inputTokens, outputTokens };
      run.latency = { totalMs: totalLatency, averageMs: resultRows.length ? Math.round(totalLatency / resultRows.length) : 0 };
      run.results = resultRows;
      run.status = 'COMPLETED';
      run.humanReviewStatus = 'PENDING';
      run.errorCode = null;
      run.errorMessage = null;
      await run.save();
      await this.audit.record({ workspaceId: String(run.workspaceId), action: 'evaluation.run_completed', resourceType: 'evaluation_run', resourceId: runId, metadata: { itemCount: resultRows.length } });
    } catch (error) {
      run.status = 'FAILED';
      run.errorCode = error instanceof Error ? error.message.slice(0, 80) : 'EVALUATION_FAILED';
      run.errorMessage = 'Evaluation gagal dijalankan. Periksa akses dokumen dan ketersediaan provider.';
      run.results = resultRows;
      await run.save();
      throw error;
    }
  }

  async getRun(user: AuthenticatedUser, runId: string): Promise<Record<string, unknown>> {
    if (!Types.ObjectId.isValid(runId)) throw new NotFoundException({ errorCode: 'EVALUATION_RUN_NOT_FOUND', message: 'Evaluation run tidak ditemukan.' });
    const run = await this.runs.findById(runId).lean();
    if (!run) throw new NotFoundException({ errorCode: 'EVALUATION_RUN_NOT_FOUND', message: 'Evaluation run tidak ditemukan.' });
    await this.permissions.assertWorkspaceAccess(user, String(run.workspaceId));
    return { run };
  }

  async listRuns(user: AuthenticatedUser, workspaceId: string, limit = 20): Promise<Record<string, unknown>> {
    await this.permissions.assertWorkspaceAccess(user, workspaceId);
    const items = await this.runs.find({ workspaceId: new Types.ObjectId(workspaceId) }).select('-results -humanReview -errorMessage').sort({ createdAt: -1 }).limit(Math.min(50, Math.max(1, limit))).lean();
    return { items };
  }

  async review(user: AuthenticatedUser, runId: string, body: ReviewEvaluationDto): Promise<Record<string, unknown>> {
    if (!Types.ObjectId.isValid(runId)) throw new NotFoundException({ errorCode: 'EVALUATION_RUN_NOT_FOUND', message: 'Evaluation run tidak ditemukan.' });
    const run = await this.runs.findById(runId);
    if (!run || run.status !== 'COMPLETED') throw new NotFoundException({ errorCode: 'EVALUATION_RUN_NOT_READY', message: 'Evaluation run belum selesai.' });
    await this.permissions.assertWorkspaceAccess(user, String(run.workspaceId), true);
    run.humanReviewStatus = 'COMPLETE';
    run.humanReview = { reviewerId: user.id, notes: body.notes.trim(), scores: body.scores, reviewedAt: new Date().toISOString() };
    await run.save();
    await this.audit.record({ user, workspaceId: String(run.workspaceId), action: 'evaluation.human_reviewed', resourceType: 'evaluation_run', resourceId: runId, metadata: { scoreCount: Object.keys(body.scores).length } });
    return { run: run.toObject() };
  }
}

const lexicalF1 = (expected: string, actual: string): number => {
  const tokens = (value: string) => new Set(value.toLocaleLowerCase('id-ID').match(/[\p{L}\p{N}]{2,}/gu) ?? []);
  const expectedTokens = tokens(expected);
  const actualTokens = tokens(actual);
  if (!expectedTokens.size || !actualTokens.size) return 0;
  const overlap = [...expectedTokens].filter((token) => actualTokens.has(token)).length;
  const precision = overlap / actualTokens.size;
  const recall = overlap / expectedTokens.size;
  return precision + recall ? 2 * precision * recall / (precision + recall) : 0;
};

const mean = (values: Array<number | null | undefined>): number | null => {
  const finite = values.filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
  return finite.length ? Number((finite.reduce((sum, value) => sum + value, 0) / finite.length).toFixed(4)) : null;
};
