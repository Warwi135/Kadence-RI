import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type EvaluationDatasetDocument = HydratedDocument<EvaluationDataset>;
export type EvaluationRunDocument = HydratedDocument<EvaluationRun>;

@Schema({ _id: false, versionKey: false })
export class EvaluationQuestion {
  @Prop({ required: true, maxlength: 2000 })
  question!: string;

  @Prop({ maxlength: 12000, default: '' })
  expectedAnswer!: string;

  @Prop({ type: [SchemaTypes.ObjectId], ref: 'ResearchDocument', default: [] })
  expectedDocumentIds!: Types.ObjectId[];

  @Prop({ type: [Object], default: [] })
  expectedCitations!: Array<{ documentId: Types.ObjectId; page: number }>;
}

@Schema({ collection: 'evaluation_datasets', timestamps: true, versionKey: false })
export class EvaluationDataset {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Workspace', required: true, index: true })
  workspaceId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 160 })
  name!: string;

  @Prop({ trim: true, maxlength: 1000, default: '' })
  description!: string;

  @Prop({ type: [EvaluationQuestion], required: true })
  items!: EvaluationQuestion[];

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  createdBy!: Types.ObjectId;
}

@Schema({ collection: 'evaluation_runs', timestamps: { createdAt: true, updatedAt: false }, versionKey: false })
export class EvaluationRun {
  @Prop({ type: SchemaTypes.ObjectId, ref: EvaluationDataset.name, required: true, index: true })
  datasetId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Workspace', required: true, index: true })
  workspaceId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  createdBy!: Types.ObjectId;

  @Prop({ required: true, enum: ['QUEUED', 'RUNNING', 'COMPLETED', 'FAILED'], default: 'QUEUED', index: true })
  status!: string;

  @Prop({ type: Object, required: true })
  configuration!: Record<string, unknown>;

  @Prop({ default: 'unknown' })
  parserVersion!: string;

  @Prop({ default: 'unknown' })
  chunkerVersion!: string;

  @Prop({ default: 'unknown' })
  embeddingModel!: string;

  @Prop({ type: Object, default: {} })
  retrievalConfig!: Record<string, unknown>;

  @Prop({ default: 'lexical-v1' })
  reranker!: string;

  @Prop({ type: String, default: null })
  llmProvider!: string | null;

  @Prop({ type: String, default: null })
  llmModel!: string | null;

  @Prop({ type: Object, default: {} })
  metrics!: Record<string, number | null>;

  @Prop({ type: Object, default: { inputTokens: 0, outputTokens: 0 } })
  tokenUsage!: { inputTokens: number; outputTokens: number };

  @Prop({ type: Object, default: { totalMs: 0, averageMs: 0 } })
  latency!: { totalMs: number; averageMs: number };

  @Prop({ type: [Object], default: [] })
  results!: Array<Record<string, unknown>>;

  @Prop({ required: true, enum: ['PENDING', 'COMPLETE'], default: 'PENDING' })
  humanReviewStatus!: string;

  @Prop({ type: Object, default: null })
  humanReview!: Record<string, unknown> | null;

  @Prop({ type: String, default: null })
  errorCode!: string | null;

  @Prop({ type: String, default: null })
  errorMessage!: string | null;
}

export const EvaluationQuestionSchema = SchemaFactory.createForClass(EvaluationQuestion);
export const EvaluationDatasetSchema = SchemaFactory.createForClass(EvaluationDataset);
EvaluationDatasetSchema.index({ workspaceId: 1, name: 1 }, { unique: true });

export const EvaluationRunSchema = SchemaFactory.createForClass(EvaluationRun);
EvaluationRunSchema.index({ datasetId: 1, createdAt: -1 });
EvaluationRunSchema.index({ workspaceId: 1, createdAt: -1 });
