import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type ProcessingJobDocument = HydratedDocument<ProcessingJob>;

@Schema({ collection: 'processing_jobs', timestamps: true, versionKey: false })
export class ProcessingJob {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'ResearchDocument', required: true, index: true })
  documentId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Workspace', required: true, index: true })
  workspaceId!: Types.ObjectId;

  @Prop({ required: true, unique: true, index: true })
  jobId!: string;

  @Prop({ required: true, default: 'queued' })
  stage!: string;

  @Prop({ required: true, enum: ['QUEUED', 'PROCESSING', 'READY', 'FAILED', 'DELETED'] })
  status!: string;

  @Prop({ required: true, min: 0, max: 100, default: 0 })
  progress!: number;

  @Prop({ default: 0 })
  attempts!: number;

  @Prop({ type: Date, default: null })
  startedAt!: Date | null;

  @Prop({ type: Date, default: null })
  finishedAt!: Date | null;

  @Prop({ type: String, default: null })
  errorCode!: string | null;

  @Prop({ type: String, default: null })
  errorMessage!: string | null;
}

export const ProcessingJobSchema = SchemaFactory.createForClass(ProcessingJob);
ProcessingJobSchema.index({ documentId: 1, createdAt: -1 });
ProcessingJobSchema.index({ status: 1, updatedAt: 1 });
