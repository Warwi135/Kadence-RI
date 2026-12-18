import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Model, Types } from 'mongoose';
import PDFDocument from 'pdfkit';
import { Document as WordDocument, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import { createRequire } from 'node:module';
import { Report, type ReportDocument } from './report.schema.js';
import { GenerateReportDto, ListReportsDto, UpdateReportDto } from './reports.dto.js';
import { DocumentsService } from '../documents/documents.service.js';
import { ChatService } from '../chat/chat.service.js';
import { PermissionsService } from '../permissions/permissions.service.js';
import { User, type UserDocument } from '../users/user.schema.js';
import { StorageService } from '../storage/storage.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { AuthenticatedUser } from '../../common/decorators.js';

interface ExportedReport {
  buffer: Buffer;
  contentType: string;
  filename: string;
}

@Injectable()
export class ReportsService {
  constructor(
    @InjectModel(Report.name) private readonly reports: Model<ReportDocument>,
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    @InjectQueue('report-generation') private readonly queue: Queue,
    private readonly documents: DocumentsService,
    private readonly chat: ChatService,
    private readonly permissions: PermissionsService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
  ) {}

  async generate(user: AuthenticatedUser, body: GenerateReportDto): Promise<{ reportId: string; status: string }> {
    const sourceIds = await this.documents.accessibleIds(user, body.workspaceId, body.documentIds);
    if (sourceIds.length === 0) throw new NotFoundException({ errorCode: 'REPORT_SOURCE_NOT_READY', message: 'Pilih setidaknya satu dokumen berizin yang sudah selesai diindeks.' });
    const report = await this.reports.create({
      workspaceId: new Types.ObjectId(body.workspaceId),
      title: body.title.trim(),
      type: body.reportType,
      sourceDocuments: sourceIds.map((id) => new Types.ObjectId(id)),
      evidence: [],
      content: '',
      format: 'draft',
      requestedFormat: body.outputFormat,
      createdBy: new Types.ObjectId(user.id),
      status: 'QUEUED',
      instructions: body.instructions.trim(),
    });
    try {
      await this.queue.add('generate', { reportId: String(report._id) }, { jobId: `report-${report._id}`, attempts: 2, backoff: { type: 'exponential', delay: 3000 }, removeOnComplete: 200, removeOnFail: 500 });
    } catch {
      report.status = 'FAILED';
      report.errorCode = 'QUEUE_UNAVAILABLE';
      report.errorMessage = 'Antrean pembuatan laporan belum tersedia.';
      await report.save();
      throw new ForbiddenException({ errorCode: 'REPORT_QUEUE_UNAVAILABLE', message: report.errorMessage });
    }
    await this.audit.record({ user, workspaceId: body.workspaceId, action: 'report.queued', resourceType: 'report', resourceId: String(report._id), metadata: { type: body.reportType, sourceCount: sourceIds.length } });
    return { reportId: String(report._id), status: report.status };
  }

  async process(reportId: string): Promise<void> {
    const report = await this.reports.findById(reportId);
    if (!report || ['DRAFT', 'ARCHIVED'].includes(report.status)) return;
    const userRecord = await this.users.findById(report.createdBy).lean();
    if (!userRecord) {
      report.status = 'FAILED';
      report.errorCode = 'REPORT_OWNER_UNAVAILABLE';
      report.errorMessage = 'Pemilik report tidak tersedia untuk menyelesaikan proses.';
      await report.save();
      throw new Error('REPORT_OWNER_UNAVAILABLE');
    }
    const user: AuthenticatedUser = {
      id: String(userRecord._id),
      email: userRecord.email,
      name: userRecord.name,
      role: userRecord.role,
      sessionId: 'background-report',
      sessionTokenHash: '',
    };
    report.status = 'PROCESSING';
    report.errorCode = null;
    report.errorMessage = null;
    await report.save();
    try {
      const prompt = reportPrompt(report.type, report.title, report.instructions, report.sourceDocuments.length);
      const result = await this.chat.ask(user, {
        workspaceId: String(report.workspaceId),
        question: prompt,
        documentIds: report.sourceDocuments.map(String),
        filters: {},
        responseMode: 'detailed',
      });
      report.content = String(result.answer ?? '');
      report.evidence = Array.isArray(result.citations) ? result.citations as Array<Record<string, unknown>> : [];
      report.status = 'DRAFT';
      report.format = 'draft';
      report.errorCode = null;
      report.errorMessage = null;
      await report.save();
      await this.audit.record({ workspaceId: String(report.workspaceId), action: 'report.generated', resourceType: 'report', resourceId: reportId, metadata: { type: report.type, evidenceCount: report.evidence.length } });
    } catch (error) {
      report.status = 'FAILED';
      report.errorCode = errorCodeFrom(error);
      report.errorMessage = 'Laporan belum dapat dibuat. Periksa provider AI dan status dokumen sumber.';
      await report.save();
      throw error;
    }
    if (report.requestedFormat !== 'draft') {
      try {
        await this.export(user, reportId, report.requestedFormat);
      } catch {
        report.status = 'DRAFT';
        report.format = 'draft';
        report.errorCode = 'REPORT_EXPORT_FAILED';
        report.errorMessage = 'Draft selesai dibuat, tetapi ekspor otomatis gagal. Anda dapat mencoba ekspor kembali dari Report Studio.';
        await report.save();
        await this.audit.record({ workspaceId: String(report.workspaceId), action: 'report.export_failed', resourceType: 'report', resourceId: reportId, metadata: { format: report.requestedFormat } });
      }
    }
  }

  async list(user: AuthenticatedUser, query: ListReportsDto, page = 1, limit = 20): Promise<Record<string, unknown>> {
    await this.permissions.assertWorkspaceAccess(user, query.workspaceId);
    const filter: Record<string, unknown> = { workspaceId: new Types.ObjectId(query.workspaceId), status: { $ne: 'ARCHIVED' } };
    if (query.type) filter.type = query.type;
    const [items, total] = await Promise.all([
      this.reports.find(filter).select('-storageKey -instructions').sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      this.reports.countDocuments(filter),
    ]);
    const permitted = [];
    for (const item of items) {
      try {
        await this.documents.accessibleIds(user, query.workspaceId, item.sourceDocuments.map(String));
        permitted.push(item);
      } catch {
        continue;
      }
    }
    return { items: permitted, pagination: { page, limit, total } };
  }

  async get(user: AuthenticatedUser, reportId: string): Promise<ReportDocument> {
    if (!Types.ObjectId.isValid(reportId)) throw new NotFoundException({ errorCode: 'REPORT_NOT_FOUND', message: 'Laporan tidak ditemukan.' });
    const report = await this.reports.findById(reportId).select('+storageKey');
    if (!report || report.status === 'ARCHIVED') throw new NotFoundException({ errorCode: 'REPORT_NOT_FOUND', message: 'Laporan tidak ditemukan.' });
    await this.permissions.assertWorkspaceAccess(user, String(report.workspaceId));
    await this.documents.accessibleIds(user, String(report.workspaceId), report.sourceDocuments.map(String));
    return report;
  }

  async update(user: AuthenticatedUser, reportId: string, body: UpdateReportDto): Promise<Record<string, unknown>> {
    const report = await this.get(user, reportId);
    if (String(report.createdBy) !== user.id && user.role !== 'ADMIN') throw new ForbiddenException({ errorCode: 'REPORT_EDIT_DENIED', message: 'Hanya pembuat laporan atau admin yang dapat mengubah draft ini.' });
    if (report.status !== 'DRAFT') throw new ForbiddenException({ errorCode: 'REPORT_NOT_EDITABLE', message: 'Laporan dapat diedit setelah draft selesai dibuat.' });
    report.content = body.content.trim();
    report.format = 'draft';
    report.storageKey = null;
    await report.save();
    await this.audit.record({ user, workspaceId: String(report.workspaceId), action: 'report.edited', resourceType: 'report', resourceId: reportId });
    return { report: report.toObject() };
  }

  async export(user: AuthenticatedUser, reportId: string, format: string): Promise<ExportedReport> {
    const report = await this.get(user, reportId);
    if (report.status !== 'DRAFT') throw new ForbiddenException({ errorCode: 'REPORT_NOT_READY', message: 'Draft laporan belum siap diekspor.' });
    if (!['pdf', 'docx', 'pptx'].includes(format)) throw new ForbiddenException({ errorCode: 'REPORT_FORMAT_INVALID', message: 'Format ekspor harus PDF, DOCX, atau PPTX.' });
    const extension = format as 'pdf' | 'docx' | 'pptx';
    const buffer = extension === 'pdf' ? await createPdf(report) : extension === 'docx' ? await createDocx(report) : await createPptx(report);
    const storageKey = `reports/${report.workspaceId}/${report._id}/report.${extension}`;
    await this.storage.saveArtifact(storageKey, buffer);
    report.storageKey = storageKey;
    report.format = extension;
    await report.save();
    await this.audit.record({ user, workspaceId: String(report.workspaceId), action: 'report.exported', resourceType: 'report', resourceId: reportId, metadata: { format: extension } });
    return { buffer, contentType: contentTypes[extension], filename: `${safeFileName(report.title)}.${extension}` };
  }
}

const reportPrompt = (type: string, title: string, instructions: string, sourceCount: number): string => {
  const formats: Record<string, string> = {
    executive_summary: 'Buat executive summary dengan tujuan, konteks, 3-5 temuan utama, implikasi, dan keterbatasan evidence.',
    research_brief: 'Buat research brief dengan latar belakang, temuan, bukti kunci, implikasi, dan pertanyaan lanjutan.',
    comparative_report: 'Buat comparative research report. Bandingkan populasi, lokasi, sampel, metodologi, definisi indikator, dan periode bila tersedia. Tunjukkan konflik temuan yang didukung dan jangan menyebut perbedaan metodologi sebagai tren waktu.',
    findings: 'Susun key findings dan evidence summary. Setiap temuan harus memiliki dukungan sumber dan batasan.',
    opportunity_risk: 'Analisis peluang dan risiko dengan dasar evidence yang jelas. Tandai rekomendasi sebagai indikatif bila evidence terbatas.',
  };
  return `${formats[type] ?? formats.research_brief} Judul draft: ${title}. Jumlah sumber yang dipilih: ${sourceCount}. Instruksi tambahan: ${instructions || 'Gunakan bahasa Indonesia profesional dan ringkas.'} Tulis draft yang dapat diedit. Sertakan keterbatasan metode, waktu, dan keterbandingan studi yang relevan.`;
};

const createPdf = (report: ReportDocument): Promise<Buffer> => new Promise((resolve, reject) => {
  const pdf = new PDFDocument({ size: 'A4', margins: { top: 56, right: 54, bottom: 56, left: 54 }, info: { Title: report.title, Author: 'Kadence Research Intelligence Hub' } });
  const chunks: Buffer[] = [];
  pdf.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
  pdf.on('end', () => resolve(Buffer.concat(chunks)));
  pdf.on('error', reject);
  pdf.fillColor('#0F766E').fontSize(9).text('KADENCE RESEARCH INTELLIGENCE', { characterSpacing: 1.1 });
  pdf.moveDown(1.5).fillColor('#18343A').fontSize(24).font('Helvetica-Bold').text(report.title, { lineGap: 4 });
  pdf.moveDown(.6).fillColor('#718096').fontSize(9).font('Helvetica').text(`Draft · ${new Intl.DateTimeFormat('id-ID', { dateStyle: 'long' }).format(new Date())}`);
  pdf.moveDown(2).fillColor('#334155').fontSize(10).font('Helvetica').text(report.content, { lineGap: 5, paragraphGap: 8 });
  addPdfSources(pdf, report.evidence);
  pdf.end();
});

const addPdfSources = (pdf: PDFKit.PDFDocument, evidence: Array<Record<string, unknown>>): void => {
  if (evidence.length === 0) return;
  pdf.addPage().fillColor('#18343A').font('Helvetica-Bold').fontSize(16).text('Sumber dan evidence');
  pdf.moveDown(.8).font('Helvetica').fontSize(9).fillColor('#52646B');
  for (const item of evidence) {
    const title = String(item.title ?? item.fileName ?? 'Dokumen riset');
    const page = Number(item.page ?? 0);
    const snippet = String(item.snippet ?? '');
    pdf.text(`${title} · halaman ${page}`, { continued: false });
    if (snippet) pdf.moveDown(.2).fillColor('#829097').text(snippet, { indent: 10 });
    pdf.moveDown(.7).fillColor('#52646B');
  }
};

const createDocx = async (report: ReportDocument): Promise<Buffer> => {
  const paragraphs = [
    new Paragraph({ text: report.title, heading: HeadingLevel.TITLE }),
    new Paragraph({ children: [new TextRun({ text: `Draft · ${new Intl.DateTimeFormat('id-ID', { dateStyle: 'long' }).format(new Date())}`, italics: true, color: '718096' })] }),
    ...report.content.split(/\n{2,}/).map((block) => new Paragraph({ text: block.trim() })),
    new Paragraph({ text: 'Sumber dan evidence', heading: HeadingLevel.HEADING_1 }),
    ...report.evidence.flatMap((item) => [
      new Paragraph({ text: `${String(item.title ?? item.fileName ?? 'Dokumen riset')} · halaman ${Number(item.page ?? 0)}`, bullet: { level: 0 } }),
      ...(item.snippet ? [new Paragraph({ text: String(item.snippet), indent: { left: 360 } })] : []),
    ]),
  ];
  const document = new WordDocument({ sections: [{ properties: {}, children: paragraphs }] });
  return Packer.toBuffer(document);
};

const createPptx = async (report: ReportDocument): Promise<Buffer> => {
  const PptxGenJS = createRequire(import.meta.url)('pptxgenjs') as PptxConstructor;
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'Kadence Research Intelligence Hub';
  pptx.subject = 'Research report draft with cited evidence';
  pptx.title = report.title;
  const titleSlide = pptx.addSlide();
  titleSlide.background = { color: 'F1F7F4' };
  titleSlide.addText('KADENCE RESEARCH INTELLIGENCE', { x: .72, y: .72, w: 8, h: .25, fontSize: 10, bold: true, charSpacing: 2, color: '0F766E' });
  titleSlide.addText(report.title, { x: .72, y: 2.05, w: 10.8, h: 1.5, fontSize: 30, bold: true, breakLine: false, color: '19383D', valign: 'middle', fit: 'shrink' });
  titleSlide.addText(`Draft · ${new Intl.DateTimeFormat('id-ID', { dateStyle: 'long' }).format(new Date())}`, { x: .75, y: 4.05, w: 8.8, h: .35, fontSize: 12, color: '70868A' });
  const sections = splitForSlides(report.content, 850);
  sections.forEach((text, index) => {
    const slide = pptx.addSlide();
    slide.addText(report.title, { x: .55, y: .3, w: 12, h: .35, fontSize: 10, bold: true, color: '0F766E' });
    slide.addShape(pptx.ShapeType.line, { x: .55, y: .78, w: 12.2, h: 0, line: { color: 'DCE9E4', width: 1 } });
    slide.addText(text, { x: .72, y: 1.08, w: 11.8, h: 5.55, fontSize: 16, breakLine: false, color: '334155', valign: 'top', paraSpaceAfter: 9, fit: 'shrink' });
    slide.addText(`${index + 1} / ${sections.length + (report.evidence.length ? 1 : 0)}`, { x: 11.7, y: 7.05, w: 1, h: .2, fontSize: 8, color: '96A5AA', align: 'right' });
  });
  if (report.evidence.length) {
    const slide = pptx.addSlide();
    slide.addText('Sumber dan evidence', { x: .72, y: .55, w: 11.5, h: .5, fontSize: 22, bold: true, color: '19383D' });
    const sourceLines = report.evidence.map((item) => `${String(item.title ?? item.fileName ?? 'Dokumen riset')} · halaman ${Number(item.page ?? 0)}\n${String(item.snippet ?? '')}`);
    slide.addText(sourceLines.join('\n\n'), { x: .75, y: 1.25, w: 11.7, h: 5.8, fontSize: 10, color: '52646B', breakLine: false, fit: 'shrink', paraSpaceAfter: 8, valign: 'top' });
  }
  const output = await pptx.write({ outputType: 'nodebuffer' });
  return Buffer.from(output as ArrayBuffer);
};

interface PptxSlide {
  background: { color: string };
  addText(text: string, options: Record<string, unknown>): void;
  addShape(shape: string, options: Record<string, unknown>): void;
}

interface PptxPresentation {
  ShapeType: { line: string };
  layout: string;
  author: string;
  subject: string;
  title: string;
  addSlide(): PptxSlide;
  write(options: { outputType: 'nodebuffer' }): Promise<unknown>;
}

type PptxConstructor = new () => PptxPresentation;

const splitForSlides = (content: string, maxChars: number): string[] => {
  const paragraphs = content.split(/\n{2,}/).map((item) => item.trim()).filter(Boolean);
  const slides: string[] = [];
  let current = '';
  for (const paragraph of paragraphs) {
    if (current && current.length + paragraph.length > maxChars) {
      slides.push(current);
      current = '';
    }
    current = current ? `${current}\n\n${paragraph}` : paragraph;
  }
  if (current) slides.push(current);
  return slides.length ? slides : ['Draft belum memiliki isi.'];
};

const safeFileName = (value: string): string => value.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100) || 'research-report';
const errorCodeFrom = (error: unknown): string => {
  if (typeof error === 'object' && error !== null && 'getResponse' in error) {
    const getResponse = (error as { getResponse?: () => unknown }).getResponse;
    if (typeof getResponse === 'function') {
      const response = getResponse.call(error);
      if (typeof response === 'object' && response !== null && 'errorCode' in response && typeof response.errorCode === 'string') return response.errorCode;
    }
  }
  return error instanceof Error ? error.message : 'REPORT_GENERATION_FAILED';
};
const contentTypes: Record<'pdf' | 'docx' | 'pptx', string> = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
