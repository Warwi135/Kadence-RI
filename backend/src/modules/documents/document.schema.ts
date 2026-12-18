import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type DocumentRecord = HydratedDocument<ResearchDocument>;
export type DocumentStatus = 'UPLOADED' | 'PROCESSING' | 'READY' | 'FAILED' | 'DELETED';
export type DocumentClassification = 'PUBLIC' | 'INTERNAL' | 'CONFIDENTIAL' | 'HIGHLY_CONFIDENTIAL';

@Schema({ _id: false, versionKey: false })
export class ProcessingEvent {
  @Prop({ required: true })
  stage!: string;

  @Prop({ required: true, enum: ['QUEUED', 'PROCESSING', 'READY', 'FAILED', 'DELETED'] })
  status!: string;

  @Prop({ required: true, min: 0, max: 100 })
  progress!: number;

  @Prop({ type: String, default: null })
  message!: string | null;

  @Prop({ default: () => new Date() })
  at!: Date;
}

@Schema({ collection: 'documents', timestamps: true, versionKey: false })
export class ResearchDocument {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Workspace', required: true, index: true })
  workspaceId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 240 })
  title!: string;

  @Prop({ required: true, maxlength: 255 })
  fileName!: string;

  @Prop({ required: true, enum: ['application/pdf'] })
  mimeType!: string;

  @Prop({ required: true, min: 1 })
  fileSize!: number;

  @Prop({ required: true, index: true })
  checksum!: string;

  @Prop({ required: true, select: false })
  storageKeyOriginal!: string;

  @Prop({ type: String, default: null, select: false })
  storageKeyJson!: string | null;

  @Prop({ type: String, default: null, select: false })
  storageKeyMarkdown!: string | null;

  @Prop({ trim: true, maxlength: 120, default: '' })
  industry!: string;

  @Prop({ type: Number, min: 1900, max: 2200, default: null })
  year!: number | null;

  @Prop({ trim: true, maxlength: 160, default: '' })
  methodology!: string;

  @Prop({ type: [String], default: [] })
  tags!: string[];

  @Prop({ required: true, enum: ['PUBLIC', 'INTERNAL', 'CONFIDENTIAL', 'HIGHLY_CONFIDENTIAL'], default: 'INTERNAL', index: true })
  classification!: DocumentClassification;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  createdBy!: Types.ObjectId;

  @Prop({ type: [SchemaTypes.ObjectId], ref: 'User', default: [] })
  accessUserIds!: Types.ObjectId[];

  @Prop({ required: true, enum: ['UPLOADED', 'PROCESSING', 'READY', 'FAILED', 'DELETED'], default: 'UPLOADED', index: true })
  status!: DocumentStatus;

  @Prop({ default: 'queued' })
  processingStage!: string;

  @Prop({ default: 0, min: 0, max: 100 })
  processingProgress!: number;

  @Prop({ type: [ProcessingEvent], default: [] })
  processingHistory!: ProcessingEvent[];

  @Prop({ default: 0 })
  pageCount!: number;

  @Prop({ default: 0 })
  totalChunks!: number;

  @Prop({ type: String, default: null })
  parserName!: string | null;

  @Prop({ type: String, default: null })
  parserVersion!: string | null;

  @Prop({ type: String, default: null })
  chunkerVersion!: string | null;

  @Prop({ type: String, default: null })
  embeddingProvider!: string | null;

  @Prop({ type: String, default: null })
  embeddingModel!: string | null;

  @Prop({ type: String, default: null })
  embeddingVersion!: string | null;

  @Prop({ type: String, default: null })
  errorCode!: string | null;

  @Prop({ type: String, default: null })
  errorMessage!: string | null;

  @Prop({ type: Date, default: null, index: true })
  deletedAt!: Date | null;
}

export const ResearchDocumentSchema = SchemaFactory.createForClass(ResearchDocument);
ResearchDocumentSchema.index({ workspaceId: 1, createdAt: -1 });
ResearchDocumentSchema.index({ workspaceId: 1, industry: 1, year: 1 });
ResearchDocumentSchema.index({ workspaceId: 1, status: 1 });
ResearchDocumentSchema.index({ workspaceId: 1, checksum: 1, deletedAt: 1 }, { unique: true, partialFilterExpression: { deletedAt: null } });
ResearchDocumentSchema.index({ createdBy: 1 });
ResearchDocumentSchema.index({ workspaceId: 1, tags: 1 });
