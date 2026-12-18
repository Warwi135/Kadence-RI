import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Insight, type InsightDocument } from './insight.schema.js';
import { ChatService } from '../chat/chat.service.js';
import { DocumentsService } from '../documents/documents.service.js';
import { PermissionsService } from '../permissions/permissions.service.js';
import type { AuthenticatedUser } from '../../common/decorators.js';
import type { CompareStudiesDto, ListInsightsDto } from './insights.dto.js';

@Injectable()
export class InsightsService {
  constructor(
    @InjectModel(Insight.name) private readonly insights: Model<InsightDocument>,
    private readonly chat: ChatService,
    private readonly documents: DocumentsService,
    private readonly permissions: PermissionsService,
  ) {}

  async compare(user: AuthenticatedUser, body: CompareStudiesDto): Promise<Record<string, unknown>> {
    if (new Set(body.documentIds).size < 2) throw new ForbiddenException({ errorCode: 'COMPARISON_REQUIRES_MULTIPLE_DOCUMENTS', message: 'Pilih setidaknya dua laporan berbeda untuk dibandingkan.' });
    const authorizedIds = await this.documents.accessibleIds(user, body.workspaceId, body.documentIds);
    if (authorizedIds.length < 2) throw new NotFoundException({ errorCode: 'COMPARISON_DOCUMENTS_NOT_READY', message: 'Diperlukan sedikitnya dua dokumen berizin yang telah selesai diindeks.' });
    const dimensions = body.comparisonDimensions?.length ? body.comparisonDimensions.join(', ') : 'populasi, lokasi, ukuran sampel, metodologi, definisi indikator, periode penelitian, dan perbedaan temuan';
    const analysisType = body.analysisType ?? 'comparison';
    const analysisGuidance: Record<string, string> = {
      comparison: `Bandingkan laporan secara seimbang pada dimensi ${dimensions}.`,
      trend: `Telusuri pola menurut periode hanya bila tahun dan definisi indikator dapat dibandingkan. Periksa perubahan metode, sampel, populasi, lokasi, serta periode ${dimensions}. Jangan menyimpulkan tren waktu dari studi yang tidak sebanding.`,
      contradiction: `Periksa apakah laporan benar-benar menyatakan temuan yang bertentangan pada kondisi yang sebanding. Bandingkan ${dimensions} dan pisahkan konflik nyata dari perbedaan metode, populasi, sampel, lokasi, periode, atau definisi.`,
      gap: `Identifikasi kandidat pertanyaan riset yang belum terjawab oleh bukti terpilih. Periksa cakupan populasi, lokasi, sampel, metode, indikator, dan periode (${dimensions}). Nyatakan gap sebagai hipotesis untuk diverifikasi, bukan sebagai fakta yang sudah terbukti.`,
    };
    const answer = await this.chat.ask(user, {
      workspaceId: body.workspaceId,
      question: `${analysisGuidance[analysisType]} Fokus pertanyaan: ${body.question}. Pisahkan fakta yang dinyatakan sumber dari sintesis. Jelaskan batas evidence yang dipakai.`,
      documentIds: authorizedIds,
      filters: {},
      responseMode: 'detailed',
    });
    const citations = Array.isArray(answer.citations) ? answer.citations as Array<Record<string, unknown>> : [];
    const limitations = Array.isArray(answer.limitations) ? answer.limitations as string[] : [];
    const conflicts = Array.isArray(answer.conflicts) ? (answer.conflicts as string[]).map((text) => ({ type: 'conflict', text, citations })) : [];
    const title = body.question.trim().slice(0, 240);
    const insight = await this.insights.create({
      workspaceId: new Types.ObjectId(body.workspaceId),
      title,
      description: String(answer.answer ?? ''),
      insightType: analysisType,
      sourceDocuments: authorizedIds.map((id) => new Types.ObjectId(id)),
      evidence: citations,
      limitations,
      createdBy: new Types.ObjectId(user.id),
      status: 'SAVED',
    });
    return {
      insightId: String(insight._id),
      summary: insight.description,
      findings: [{ type: 'synthesis', text: insight.description, citations }],
      conflicts,
      limitations,
      citations,
      sourceDocuments: authorizedIds,
    };
  }

  async list(user: AuthenticatedUser, query: ListInsightsDto, page = 1, limit = 20): Promise<Record<string, unknown>> {
    await this.permissions.assertWorkspaceAccess(user, query.workspaceId);
    const filter: Record<string, unknown> = { workspaceId: new Types.ObjectId(query.workspaceId), status: query.status ?? 'SAVED' };
    if (query.type) filter.insightType = query.type;
    const [items, total] = await Promise.all([
      this.insights.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      this.insights.countDocuments(filter),
    ]);
    const permitted = [];
    for (const item of items) {
      const sourceIds = item.sourceDocuments.map(String);
      try {
        await this.documents.accessibleIds(user, query.workspaceId, sourceIds);
        permitted.push(item);
      } catch {
        continue;
      }
    }
    return { items: permitted, pagination: { page, limit, total } };
  }
}
