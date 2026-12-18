import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ConfigService } from '@nestjs/config';
import { ProcessorClientService } from './processor-client.service.js';
import { ProcessingJob, type ProcessingJobDocument } from './processing-job.schema.js';
import { ResearchDocument, type DocumentRecord } from '../documents/document.schema.js';
import { ProviderService } from '../providers/provider.service.js';
import { VectorStoreService } from '../providers/vector-store.service.js';
import { StorageService } from '../storage/storage.service.js';
import { AuditService } from '../audit/audit.service.js';

interface IngestionTask {
  documentId: string;
  workspaceId: string;
  storageKey?: string;
}

@Injectable()
export class IngestionService {
  constructor(
    @InjectModel(ResearchDocument.name) private readonly documents: Model<DocumentRecord>,
    @InjectModel(ProcessingJob.name) private readonly processingJobs: Model<ProcessingJobDocument>,
    private readonly processor: ProcessorClientService,
    private readonly providers: ProviderService,
    private readonly vectors: VectorStoreService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
  ) {}

  async processDocument(task: IngestionTask, jobId: string, attemptsMade: number, maxAttempts: number): Promise<void> {
    const document = await this.documents.findOne({ _id: task.documentId, workspaceId: task.workspaceId, deletedAt: null }).select('+storageKeyOriginal');
    if (!document) return;
    const now = new Date();
    await this.setProgress(document, jobId, 'parsing', 12, 'Memeriksa struktur dan halaman PDF.', 'PROCESSING', now);
    try {
      const parsed = await this.processor.process(String(document._id), document.storageKeyOriginal);
      if (parsed.documentId !== String(document._id) || parsed.pageCount < 1 || parsed.pageCount > this.config.get<number>('MAX_DOCUMENT_PAGES', 500)) {
        throw new Error('PDF_PAGE_LIMIT');
      }
      if (!Array.isArray(parsed.chunks) || parsed.chunks.length === 0) throw new Error('NO_EXTRACTABLE_TEXT');
      await this.setProgress(document, jobId, 'normalizing', 34, 'Menyimpan teks terstruktur dan provenance halaman.', 'PROCESSING');
      const jsonKey = `structured/json/${task.workspaceId}/${task.documentId}.json`;
      const markdownKey = `structured/markdown/${task.workspaceId}/${task.documentId}.md`;
      await Promise.all([
        this.storage.saveArtifact(jsonKey, JSON.stringify(parsed.structuredJson)),
        this.storage.saveArtifact(markdownKey, parsed.markdown),
      ]);
      const artifactUpdate = await this.documents.updateOne({ _id: document._id, deletedAt: null, status: { $ne: 'DELETED' } }, { $set: {
        storageKeyJson: jsonKey,
        storageKeyMarkdown: markdownKey,
        pageCount: parsed.pageCount,
        totalChunks: parsed.chunks.length,
        parserName: parsed.parserName,
        parserVersion: parsed.parserVersion,
        chunkerVersion: parsed.chunkerVersion,
      } });
      if (artifactUpdate.matchedCount === 0) return;
      await this.setProgress(document, jobId, 'embedding', 52, `${parsed.chunks.length} potongan bukti disiapkan untuk embedding.`, 'PROCESSING');
      const embedded = await this.providers.embed(parsed.chunks.map((chunk) => chunk.text), [document.classification]);
      await this.setProgress(document, jobId, 'indexing', 82, 'Menyimpan vektor dense dan sparse dengan filter akses.', 'PROCESSING');
      await this.vectors.deleteDocument(String(document._id));
      await this.vectors.upsertChunks(String(document.workspaceId), String(document._id), parsed.chunks, embedded.vectors, {
        title: document.title,
        fileName: document.fileName,
        industry: document.industry,
        year: document.year,
        methodology: document.methodology,
        tags: document.tags,
        classification: document.classification,
        parserVersion: parsed.parserVersion,
        chunkerVersion: parsed.chunkerVersion,
        embeddingVersion: embedded.version,
      });
      const current = await this.documents.findOne({ _id: document._id, deletedAt: null, status: { $ne: 'DELETED' } });
      if (!current || current.status === 'DELETED' || current.deletedAt) {
        await this.vectors.deleteDocument(String(document._id));
        return;
      }
      current.status = 'READY';
      current.processingStage = 'ready';
      current.processingProgress = 100;
      current.embeddingProvider = embedded.provider;
      current.embeddingModel = embedded.model;
      current.embeddingVersion = embedded.version;
      current.errorCode = null;
      current.errorMessage = null;
      current.processingHistory.push({ stage: 'ready', status: 'READY', progress: 100, message: 'Dokumen siap dicari.', at: new Date() });
      await current.save();
      await this.processingJobs.updateOne({ jobId }, { $set: { stage: 'ready', status: 'READY', progress: 100, finishedAt: new Date(), errorCode: null, errorMessage: null } });
      await this.audit.record({ workspaceId: task.workspaceId, action: 'document.ready', resourceType: 'document', resourceId: String(document._id), metadata: { pageCount: parsed.pageCount, chunkCount: parsed.chunks.length, parser: parsed.parserName } });
    } catch (error) {
      const code = errorCodeFrom(error);
      const current = await this.documents.findOne({ _id: document._id, deletedAt: null, status: { $ne: 'DELETED' } });
      if (!current) return;
      const retrying = attemptsMade + 1 < maxAttempts;
      const message = safeProcessingMessage(code);
      const status = retrying ? 'PROCESSING' : 'FAILED';
      const stage = retrying ? 'retrying' : 'failed';
      current.status = status;
      current.processingStage = stage;
      current.errorCode = code;
      current.errorMessage = message;
      current.processingHistory.push({ stage, status, progress: current.processingProgress, message, at: new Date() });
      await current.save();
      await this.processingJobs.updateOne({ jobId }, { $set: { stage, status, errorCode: code, errorMessage: message, ...(retrying ? {} : { finishedAt: new Date() }) } });
      if (!retrying) await this.audit.record({ workspaceId: task.workspaceId, action: 'document.processing_failed', resourceType: 'document', resourceId: String(document._id), metadata: { errorCode: code } });
      throw error;
    }
  }

  async cleanupDocument(task: IngestionTask, jobId: string): Promise<void> {
    const document = await this.documents.findById(task.documentId).select('+storageKeyOriginal');
    if (!document) return;
    await this.vectors.deleteDocument(task.documentId);
    await this.storage.removeDocumentFiles(task.workspaceId, task.documentId, document.storageKeyOriginal);
    await this.processingJobs.updateOne({ jobId }, { $set: { stage: 'cleanup', status: 'DELETED', progress: 100, finishedAt: new Date() } });
  }

  async createJobRecord(task: IngestionTask, jobId: string, stage: string): Promise<void> {
    const documentId = new Types.ObjectId(task.documentId);
    const workspaceId = new Types.ObjectId(task.workspaceId);
    await this.processingJobs.updateOne(
      { jobId },
      { $set: { documentId, workspaceId, stage, status: 'QUEUED', progress: 0, attempts: 0, errorCode: null, errorMessage: null } },
      { upsert: true },
    );
  }

  async setQueued(documentId: string, jobId: string): Promise<void> {
    await this.documents.updateOne({ _id: documentId }, { $set: { status: 'UPLOADED', processingStage: 'queued', processingProgress: 0, errorCode: null, errorMessage: null }, $push: { processingHistory: { stage: 'queued', status: 'QUEUED', progress: 0, message: 'Dokumen masuk antrean.', at: new Date() } } });
    await this.processingJobs.updateOne({ jobId }, { $set: { stage: 'queued', status: 'QUEUED', progress: 0, attempts: 0 } });
  }

  private async setProgress(document: DocumentRecord, jobId: string, stage: string, progress: number, message: string, status = 'PROCESSING', startedAt?: Date): Promise<void> {
    const result = await this.documents.updateOne({ _id: document._id, deletedAt: null, status: { $ne: 'DELETED' } }, {
      $set: { status, processingStage: stage, processingProgress: progress },
      $push: { processingHistory: { stage, status: 'PROCESSING', progress, message, at: new Date() } },
    });
    if (result.matchedCount === 0) throw new Error('DOCUMENT_DELETED');
    await this.processingJobs.updateOne({ jobId }, { $set: { stage, status: 'PROCESSING', progress, ...(startedAt ? { startedAt } : {}) }, $inc: { attempts: startedAt ? 1 : 0 } });
  }
}

const safeProcessingMessage = (code: string): string => {
  const messages: Record<string, string> = {
    PDF_PAGE_LIMIT: 'PDF kosong atau jumlah halamannya melebihi batas yang didukung.',
    NO_EXTRACTABLE_TEXT: 'Tidak ditemukan teks yang dapat diproses pada PDF.',
    PROVIDER_POLICY_BLOCKED: 'Kebijakan klasifikasi memblokir provider embedding yang dipilih.',
    PROVIDER_NOT_CONFIGURED: 'Provider embedding belum dikonfigurasi.',
    AI_PROVIDER_UNAVAILABLE: 'Provider embedding tidak tersedia. Periksa layanan atau modelnya.',
    VECTOR_DIMENSION_MISMATCH: 'Dimensi embedding berubah. Diperlukan migrasi indeks sebelum pemrosesan ulang.',
    PROCESSOR_UNAVAILABLE: 'Layanan pemrosesan dokumen tidak tersedia.',
    PDF_SIGNATURE_INVALID: 'Berkas tidak memiliki signature PDF yang valid.',
    PDF_ENCRYPTED: 'PDF dilindungi kata sandi dan belum didukung.',
    PDF_MALFORMED: 'Struktur PDF tidak dapat dibaca.',
    DOCUMENT_DELETED: 'Dokumen dihapus saat pemrosesan berlangsung.',
  };
  return messages[code] ?? 'Pemrosesan gagal. Periksa pengaturan provider, parser, dan infrastruktur.';
};

const errorCodeFrom = (error: unknown): string => {
  if (typeof error === 'object' && error !== null && 'getResponse' in error && typeof error.getResponse === 'function') {
    const response = error.getResponse();
    if (typeof response === 'object' && response !== null && 'errorCode' in response && typeof response.errorCode === 'string') return response.errorCode;
  }
  return error instanceof Error ? error.message : 'PROCESSING_FAILED';
};
