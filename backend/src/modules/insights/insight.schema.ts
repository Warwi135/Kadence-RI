import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type InsightDocument = HydratedDocument<Insight>;

@Schema({ collection: 'insights', timestamps: true, versionKey: false })
export class Insight {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Workspace', required: true, index: true })
  workspaceId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 240 })
  title!: string;

  @Prop({ required: true, maxlength: 12000 })
  description!: string;

  @Prop({ required: true, enum: ['comparison', 'trend', 'contradiction', 'gap'], index: true })
  insightType!: string;

  @Prop({ type: [SchemaTypes.ObjectId], ref: 'ResearchDocument', required: true })
  sourceDocuments!: Types.ObjectId[];

  @Prop({ type: [Object], default: [] })
  evidence!: Array<Record<string, unknown>>;

  @Prop({ type: [String], default: [] })
  limitations!: string[];

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  createdBy!: Types.ObjectId;

  @Prop({ required: true, enum: ['SAVED', 'ARCHIVED'], default: 'SAVED' })
  status!: string;
}

export const InsightSchema = SchemaFactory.createForClass(Insight);
InsightSchema.index({ workspaceId: 1, insightType: 1 });
InsightSchema.index({ workspaceId: 1, createdAt: -1 });
