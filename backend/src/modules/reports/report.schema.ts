import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type ReportDocument = HydratedDocument<Report>;

@Schema({ collection: 'reports', timestamps: true, versionKey: false })
export class Report {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Workspace', required: true, index: true })
  workspaceId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 240 })
  title!: string;

  @Prop({ required: true, enum: ['executive_summary', 'research_brief', 'comparative_report', 'findings', 'opportunity_risk'] })
  type!: string;

  @Prop({ type: [SchemaTypes.ObjectId], ref: 'ResearchDocument', required: true })
  sourceDocuments!: Types.ObjectId[];

  @Prop({ type: [Object], default: [] })
  evidence!: Array<Record<string, unknown>>;

  @Prop({ maxlength: 50000, default: '' })
  content!: string;

  @Prop({ type: String, default: null, select: false })
  storageKey!: string | null;

  @Prop({ required: true, enum: ['draft', 'pdf', 'docx', 'pptx'], default: 'draft' })
  format!: string;

  @Prop({ required: true, enum: ['draft', 'pdf', 'docx', 'pptx'], default: 'draft' })
  requestedFormat!: string;

  @Prop({ required: true, type: SchemaTypes.ObjectId, ref: 'User', index: true })
  createdBy!: Types.ObjectId;

  @Prop({ required: true, enum: ['QUEUED', 'PROCESSING', 'DRAFT', 'FAILED', 'ARCHIVED'], default: 'QUEUED', index: true })
  status!: string;

  @Prop({ type: String, default: null })
  errorCode!: string | null;

  @Prop({ type: String, default: null })
  errorMessage!: string | null;

  @Prop({ maxlength: 5000, default: '' })
  instructions!: string;
}

export const ReportSchema = SchemaFactory.createForClass(Report);
ReportSchema.index({ workspaceId: 1, createdBy: 1, createdAt: -1 });
