import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ResearchDocument, type DocumentRecord } from '../documents/document.schema.js';
import { PermissionsService } from '../permissions/permissions.service.js';
import type { AuthenticatedUser } from '../../common/decorators.js';

@Injectable()
export class DashboardService {
  constructor(
    @InjectModel(ResearchDocument.name) private readonly documents: Model<DocumentRecord>,
    private readonly permissions: PermissionsService,
  ) {}

  async overview(user: AuthenticatedUser, workspaceId: string): Promise<Record<string, unknown>> {
    await this.permissions.assertWorkspaceAccess(user, workspaceId);
    const scope = { workspaceId: new Types.ObjectId(workspaceId), deletedAt: null };
    const [totalDocuments, readyDocuments, processingDocuments, failedDocuments, industry, methodology, timeline, topics, recentDocuments] = await Promise.all([
      this.documents.countDocuments(scope),
      this.documents.countDocuments({ ...scope, status: 'READY' }),
      this.documents.countDocuments({ ...scope, status: { $in: ['UPLOADED', 'PROCESSING'] } }),
      this.documents.countDocuments({ ...scope, status: 'FAILED' }),
      this.documents.aggregate([{ $match: scope }, { $match: { industry: { $nin: ['', null] } } }, { $group: { _id: '$industry', count: { $sum: 1 } } }, { $sort: { count: -1, _id: 1 } }, { $limit: 8 }]),
      this.documents.aggregate([{ $match: scope }, { $match: { methodology: { $nin: ['', null] } } }, { $group: { _id: '$methodology', count: { $sum: 1 } } }, { $sort: { count: -1, _id: 1 } }, { $limit: 8 }]),
      this.documents.aggregate([{ $match: { ...scope, year: { $ne: null } } }, { $group: { _id: '$year', count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
      this.documents.aggregate([{ $match: { ...scope, tags: { $type: 'array', $ne: [] } } }, { $unwind: '$tags' }, { $match: { tags: { $nin: ['', null] } } }, { $group: { _id: '$tags', count: { $sum: 1 } } }, { $sort: { count: -1, _id: 1 } }, { $limit: 10 }]),
      this.documents.find(scope).select('title fileName industry year status processingProgress updatedAt').sort({ updatedAt: -1 }).limit(5).lean(),
    ]);
    return {
      metrics: { totalDocuments, readyDocuments, processingDocuments, failedDocuments, yearCoverage: timeline.length },
      charts: [
        { id: 'industry', label: 'Cakupan industri', data: industry.map((item: { _id: string; count: number }) => ({ label: item._id, value: item.count })) },
        { id: 'methodology', label: 'Metodologi', data: methodology.map((item: { _id: string; count: number }) => ({ label: item._id, value: item.count })) },
        { id: 'timeline', label: 'Riset per tahun', data: timeline.map((item: { _id: number; count: number }) => ({ label: String(item._id), value: item.count })) },
        { id: 'topics', label: 'Topik riset dari tags', data: topics.map((item: { _id: string; count: number }) => ({ label: item._id, value: item.count })) },
      ],
      recentDocuments,
      generatedAt: new Date().toISOString(),
    };
  }

  async ask(user: AuthenticatedUser, workspaceId: string, question: string): Promise<Record<string, unknown>> {
    const overview = await this.overview(user, workspaceId);
    const metrics = overview.metrics as { totalDocuments: number; readyDocuments: number; processingDocuments: number; failedDocuments: number };
    const charts = overview.charts as Array<{ id: string; label: string; data: Array<{ label: string; value: number }> }>;
    const normalized = question.toLocaleLowerCase('id-ID');
    const chart = normalized.includes('industri') ? charts.find((item) => item.id === 'industry')
      : normalized.includes('metodologi') || normalized.includes('metode') ? charts.find((item) => item.id === 'methodology')
        : normalized.includes('tahun') || normalized.includes('periode') ? charts.find((item) => item.id === 'timeline')
          : normalized.includes('topik') || normalized.includes('tag') ? charts.find((item) => item.id === 'topics')
            : undefined;
    if (chart) {
      const result = chart.data.length ? chart.data.map((item) => `${item.label}: ${item.value} dokumen`).join('; ') : 'belum ada metadata yang tercatat';
      return { answer: `${chart.label}: ${result}.`, source: 'metadata workspace', limitations: ['Jawaban ini hanya memakai metadata yang diisi saat unggah; bukan hasil pembacaan isi laporan.'] };
    }
    if (/(berapa|jumlah|total|siap|proses|gagal|status|dokumen)/u.test(normalized)) {
      return {
        answer: `Workspace memiliki ${metrics.totalDocuments} dokumen, ${metrics.readyDocuments} siap dianalisis, ${metrics.processingDocuments} sedang diproses, dan ${metrics.failedDocuments} gagal diproses.`,
        source: 'metadata workspace',
        limitations: ['Untuk pertanyaan tentang temuan isi laporan, gunakan AI Analyst agar jawaban menyertakan bukti halaman.'],
      };
    }
    return {
      answer: 'Pertanyaan ini tidak dapat dijawab dari agregasi metadata yang tersedia. Tanyakan jumlah atau status dokumen, cakupan industri, metodologi, tahun, atau topik yang tercatat.',
      source: 'metadata workspace',
      limitations: ['Ask Your Dashboard tidak membaca isi PDF dan tidak menghasilkan interpretasi AI.'],
    };
  }
}
