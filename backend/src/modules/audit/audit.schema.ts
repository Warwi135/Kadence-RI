import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type AuditLogDocument = HydratedDocument<AuditLog>;

@Schema({ collection: 'audit_logs', timestamps: { createdAt: true, updatedAt: false }, versionKey: false })
export class AuditLog {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Workspace', default: null, index: true })
  workspaceId!: Types.ObjectId | null;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', default: null, index: true })
  userId!: Types.ObjectId | null;

  @Prop({ required: true, maxlength: 100 })
  action!: string;

  @Prop({ required: true, maxlength: 80 })
  resourceType!: string;

  @Prop({ type: String, default: null, maxlength: 100 })
  resourceId!: string | null;

  @Prop({ type: Object, default: {} })
  metadataRedacted!: Record<string, string | number | boolean | null>;

  @Prop({ type: String, default: null, maxlength: 128 })
  requestIdHash!: string | null;
}

export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);
AuditLogSchema.index({ workspaceId: 1, createdAt: -1 });
AuditLogSchema.index({ userId: 1, createdAt: -1 });
AuditLogSchema.index({ resourceType: 1, resourceId: 1 });
