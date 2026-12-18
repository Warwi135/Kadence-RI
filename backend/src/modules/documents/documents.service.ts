import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { Model, Types } from 'mongoose';
import { ResearchDocument, type DocumentRecord } from './document.schema.js';
import { PermissionsService } from '../permissions/permissions.service.js';
import { StorageService } from '../storage/storage.service.js';
import { IngestionQueueService } from '../ingestion/ingestion-queue.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { UploadDocumentDto, ListDocumentsDto } from './documents.dto.js';

@Injectable()
export class DocumentsService {
  constructor(
    @InjectModel(ResearchDocument.name) private readonly documents: Model<DocumentRecord>,
    private readonly permissions: PermissionsService,
    private readonly storage: StorageService,
    private readonly ingestion: IngestionQueueService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
  ) {}

  async upload(user: AuthenticatedUser, dto: UploadDocumentDto, file: Express.Multer.File): Promise<Record<string, unknown>> {
    try {
      await this.permissions.assertWorkspaceAccess(user, dto.workspaceId, true);
    } catch (error) {
      if (file?.path) await this.storage.removeTemporary(file.path);
      throw error;
    }
    if (!file) throw new ConflictException({ errorCode: 'PDF_REQUIRED', message: 'Pilih satu berkas PDF untuk diunggah.' });
    if (file.mimetype !== 'application/pdf' || !file.originalname.toLowerCase().endsWith('.pdf')) {
      await this.storage.removeTemporary(file.path);
      throw new ConflictException({ errorCode: 'PDF_TYPE_INVALID', message: 'Hanya berkas PDF yang didukung.' });
    }
    if (file.size > this.config.get<number>('MAX_UPLOAD_BYTES', 52428800)) {
      await this.storage.removeTemporary(file.path);
      throw new ConflictException({ errorCode: 'PDF_SIZE_LIMIT', message: 'Ukuran PDF melebihi batas unggahan.' });
    }
    let checksum: string;
    try {
      checksum = await checksumAndValidatePdf(file.path);
    } catch (error) {
      await this.storage.removeTemporary(file.path);
      throw error;
    }
    let selectedAccessIds: string[];
    try {
      selectedAccessIds = dto.accessUserIds.length ? await this.permissions.assertActiveWorkspaceMembers(dto.workspaceId, dto.accessUserIds) : [];
    } catch (error) {
      await this.storage.removeTemporary(file.path);
      throw error;
    }
    const accessUserIds = [...new Set([...selectedAccessIds, user.id])].map((id) => new Types.ObjectId(id));
    const duplicate = await this.documents.findOne({ workspaceId: dto.workspaceId, checksum, deletedAt: null }).lean();
    if (duplicate) {
      await this.storage.removeTemporary(file.path);
      throw new ConflictException({ errorCode: 'DOCUMENT_DUPLICATE', message: 'Berkas dengan isi yang sama sudah tersimpan di workspace ini.', details: { documentId: String(duplicate._id) } });
    }
    const documentId = new Types.ObjectId();
    const storageKey = await this.storage.storeOriginal(file.path, dto.workspaceId, String(documentId), file.originalname);
    try {
      const title = dto.title.trim() || file.originalname.replace(/\.pdf$/i, '');
      const document = await this.documents.create({
        _id: documentId,
        workspaceId: new Types.ObjectId(dto.workspaceId),
        title,
        fileName: normalizeDisplayFileName(file.originalname),
        mimeType: 'application/pdf',
        fileSize: file.size,
        checksum,
        storageKeyOriginal: storageKey,
        industry: dto.industry.trim(),
        year: dto.year ?? null,
        methodology: dto.methodology.trim(),
        tags: dto.tags,
        classification: dto.classification,
        createdBy: new Types.ObjectId(user.id),
        accessUserIds,
        status: 'UPLOADED',
        processingStage: 'queued',
        processingProgress: 0,
        processingHistory: [{ stage: 'queued', status: 'QUEUED', progress: 0, message: 'Dokumen masuk antrean.', at: new Date() }],
        deletedAt: null,
      });
      const jobId = await this.ingestion.enqueueDocument({ documentId: String(document._id), workspaceId: dto.workspaceId, storageKey });
      await this.audit.record({ user, workspaceId: dto.workspaceId, action: 'document.uploaded', resourceType: 'document', resourceId: String(document._id), metadata: { fileSize: file.size, classification: dto.classification } });
      return { documentId: String(document._id), jobId, status: document.status };
    } catch (error) {
      const document = await this.documents.findById(documentId).catch(() => null);
      if (!document) await this.storage.removeDocumentFiles(dto.workspaceId, String(documentId), storageKey);
      else if (document.status === 'UPLOADED') {
        document.status = 'FAILED';
        document.processingStage = 'failed';
        document.errorCode = 'QUEUE_UNAVAILABLE';
        document.errorMessage = 'Dokumen tersimpan, tetapi antrean pemrosesan belum tersedia.';
        document.processingHistory.push({ stage: 'failed', status: 'FAILED', progress: 0, message: document.errorMessage, at: new Date() });
        await document.save();
      }
      throw error;
    }
  }

  async list(user: AuthenticatedUser, query: ListDocumentsDto): Promise<{ items: Array<Record<string, unknown>>; pagination: { page: number; limit: number; total: number } }> {
    await this.permissions.assertWorkspaceAccess(user, query.workspaceId);
    const filter: Record<string, unknown> = {
      workspaceId: new Types.ObjectId(query.workspaceId),
      deletedAt: null,
      $or: [{ accessUserIds: { $size: 0 } }, { accessUserIds: new Types.ObjectId(user.id) }],
    };
    if (query.industry) filter.industry = query.industry;
    if (query.year) filter.year = query.year;
    if (query.methodology) filter.methodology = query.methodology;
    if (query.status) filter.status = query.status;
    if (query.tag) filter.tags = query.tag;
    if (query.search) {
      const search = escapeRegex(query.search);
      filter.$and = [{ $or: [{ title: { $regex: search, $options: 'i' } }, { fileName: { $regex: search, $options: 'i' } }, { tags: { $regex: search, $options: 'i' } }] }];
    }
    const sort = { [query.sort ?? 'createdAt']: query.order === 'asc' ? 1 : -1 } as Record<string, 1 | -1>;
    const [items, total] = await Promise.all([
      this.documents.find(filter).select('-storageKeyOriginal -storageKeyJson -storageKeyMarkdown -checksum').sort(sort).skip(((query.page ?? 1) - 1) * (query.limit ?? 20)).limit(query.limit ?? 20).lean(),
      this.documents.countDocuments(filter),
    ]);
    return { items: items.map(publicDocument), pagination: { page: query.page ?? 1, limit: query.limit ?? 20, total } };
  }

  async findOne(user: AuthenticatedUser, id: string): Promise<Record<string, unknown>> {
    const document = await this.findAuthorized(user, id);
    return { document: publicDocument(document) };
  }

  async related(user: AuthenticatedUser, id: string): Promise<Record<string, unknown>> {
    const source = await this.findAuthorized(user, id);
    const metadataMatches: Array<Record<string, unknown>> = [];
    if (source.industry) metadataMatches.push({ industry: source.industry });
    if (source.methodology) metadataMatches.push({ methodology: source.methodology });
    if (source.year) metadataMatches.push({ year: { $gte: source.year - 2, $lte: source.year + 2 } });
    const tags = source.tags.filter(Boolean);
    if (tags.length) metadataMatches.push({ tags: { $in: tags } });
    if (!metadataMatches.length) return { sourceDocumentId: id, items: [] };
    const candidates = await this.documents.find({
      workspaceId: source.workspaceId,
      _id: { $ne: source._id },
      status: 'READY',
      deletedAt: null,
      $and: [
        { $or: [{ accessUserIds: { $size: 0 } }, { accessUserIds: new Types.ObjectId(user.id) }] },
        { $or: metadataMatches },
      ],
    }).select('-storageKeyOriginal -storageKeyJson -storageKeyMarkdown -checksum').limit(100).lean();
    const ranked = candidates.map((candidate) => {
      const reasons: string[] = [];
      let score = 0;
      if (source.industry && candidate.industry === source.industry) { score += 3; reasons.push('industri'); }
      if (source.methodology && candidate.methodology === source.methodology) { score += 2; reasons.push('metodologi'); }
      if (source.year && candidate.year && Math.abs(source.year - candidate.year) <= 2) {
        score += Math.max(1, 3 - Math.abs(source.year - candidate.year));
        reasons.push('tahun berdekatan');
      }
      const sharedTags = candidate.tags.filter((tag) => tags.includes(tag));
      if (sharedTags.length) { score += sharedTags.length * 2; reasons.push(`tags: ${sharedTags.join(', ')}`); }
      return { document: candidate, score, reasons };
    }).sort((left, right) => right.score - left.score || left.document.title.localeCompare(right.document.title, 'id')).slice(0, 8);
    return {
      sourceDocumentId: id,
      items: ranked.map(({ document, score, reasons }) => ({ ...publicDocument(document), relatedScore: score, relatedBy: reasons })),
    };
  }

  async status(user: AuthenticatedUser, id: string): Promise<Record<string, unknown>> {
    const document = await this.findAuthorized(user, id);
    return {
      status: document.status,
      stage: document.processingStage,
      progress: document.processingProgress,
      error: document.errorMessage,
      errorCode: document.errorCode,
      history: document.processingHistory,
    };
  }

  async file(user: AuthenticatedUser, id: string): Promise<{ document: DocumentRecord; path: string }> {
    const document = await this.findAuthorized(user, id, true);
    if (!document.storageKeyOriginal) throw new NotFoundException({ errorCode: 'PDF_NOT_FOUND', message: 'Berkas PDF tidak tersedia.' });
    return { document, path: this.storage.resolve(document.storageKeyOriginal) };
  }

  async pagePreview(user: AuthenticatedUser, id: string, page: number): Promise<Record<string, unknown>> {
    const document = await this.findAuthorized(user, id);
    if (!Number.isInteger(page) || page < 1 || (document.pageCount > 0 && page > document.pageCount)) {
      throw new NotFoundException({ errorCode: 'PDF_PAGE_NOT_FOUND', message: 'Halaman PDF tidak ditemukan.' });
    }
    return { documentId: id, page, previewUrl: `/api/documents/${id}/file#page=${page}` };
  }

  async remove(user: AuthenticatedUser, id: string): Promise<{ success: true; cleanupJobId: string }> {
    const document = await this.findAuthorized(user, id, false, true);
    if (document.status === 'DELETED') return { success: true, cleanupJobId: `cleanup-${id}` };
    document.status = 'DELETED';
    document.processingStage = 'cleanup';
    document.processingProgress = 100;
    document.deletedAt = new Date();
    document.processingHistory.push({ stage: 'cleanup', status: 'DELETED', progress: 100, message: 'Dokumen dihapus dan dikeluarkan dari pencarian.', at: new Date() });
    await document.save();
    const cleanupJobId = await this.ingestion.enqueueCleanup({ documentId: id, workspaceId: String(document.workspaceId), storageKey: document.storageKeyOriginal });
    await this.audit.record({ user, workspaceId: String(document.workspaceId), action: 'document.deleted', resourceType: 'document', resourceId: id });
    return { success: true, cleanupJobId };
  }

  async accessibleIds(user: AuthenticatedUser, workspaceId: string, requestedIds?: string[], filters: { industry?: string; year?: number; methodology?: string; tags?: string[] } = {}): Promise<string[]> {
    await this.permissions.assertWorkspaceAccess(user, workspaceId);
    const filter: Record<string, unknown> = {
      workspaceId: new Types.ObjectId(workspaceId),
      status: 'READY',
      deletedAt: null,
      $or: [{ accessUserIds: { $size: 0 } }, { accessUserIds: new Types.ObjectId(user.id) }],
    };
    if (requestedIds?.length) {
      if (requestedIds.some((id) => !Types.ObjectId.isValid(id))) throw new NotFoundException({ errorCode: 'DOCUMENT_NOT_FOUND', message: 'Satu atau beberapa dokumen tidak ditemukan.' });
      filter._id = { $in: requestedIds.map((id) => new Types.ObjectId(id)) };
    }
    if (filters.industry) filter.industry = filters.industry;
    if (filters.year) filter.year = filters.year;
    if (filters.methodology) filter.methodology = filters.methodology;
    if (filters.tags?.length) filter.tags = { $in: filters.tags };
    const documents = await this.documents.find(filter).select('_id').lean();
    if (requestedIds?.length && documents.length !== new Set(requestedIds).size) {
      throw new ForbiddenException({ errorCode: 'DOCUMENT_ACCESS_DENIED', message: 'Satu atau beberapa dokumen tidak dapat diakses.' });
    }
    return documents.map((document) => String(document._id));
  }

  async getReadyDocuments(ids: string[]): Promise<DocumentRecord[]> {
    return this.documents.find({ _id: { $in: ids }, status: 'READY', deletedAt: null }).select('+storageKeyOriginal').exec();
  }

  private async findAuthorized(user: AuthenticatedUser, id: string, includeStorage = false, write = false): Promise<DocumentRecord> {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException({ errorCode: 'DOCUMENT_NOT_FOUND', message: 'Dokumen tidak ditemukan.' });
    const document = await this.documents.findOne({
      _id: new Types.ObjectId(id),
      deletedAt: null,
      $or: [{ accessUserIds: { $size: 0 } }, { accessUserIds: new Types.ObjectId(user.id) }],
    }).select(includeStorage ? '+storageKeyOriginal' : '-storageKeyOriginal -storageKeyJson -storageKeyMarkdown -checksum').exec();
    if (!document) throw new NotFoundException({ errorCode: 'DOCUMENT_NOT_FOUND', message: 'Dokumen tidak ditemukan.' });
    await this.permissions.assertWorkspaceAccess(user, String(document.workspaceId), write);
    return document;
  }
}

const checksumAndValidatePdf = async (filePath: string): Promise<string> => {
  const hash = createHash('sha256');
  let header = Buffer.alloc(0);
  for await (const part of createReadStream(filePath)) {
    const chunk = Buffer.isBuffer(part) ? part : Buffer.from(part);
    if (header.length < 5) header = Buffer.concat([header, chunk.subarray(0, 5 - header.length)]);
    hash.update(chunk);
  }
  if (header.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw new ConflictException({ errorCode: 'PDF_SIGNATURE_INVALID', message: 'Isi berkas tidak memiliki signature PDF yang valid.' });
  }
  return hash.digest('hex');
};

const normalizeDisplayFileName = (name: string): string => name.normalize('NFKC').replace(/[\u0000-\u001f\\/]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 255);
const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const publicDocument = (document: Record<string, unknown> | DocumentRecord): Record<string, unknown> => {
  const source = typeof (document as DocumentRecord).toObject === 'function' ? (document as DocumentRecord).toObject() : document as Record<string, unknown>;
  const { storageKeyOriginal, storageKeyJson, storageKeyMarkdown, checksum, ...safe } = source;
  void storageKeyOriginal;
  void storageKeyJson;
  void storageKeyMarkdown;
  void checksum;
  return safe;
};
