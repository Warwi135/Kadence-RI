import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type WorkspaceDocument = HydratedDocument<Workspace>;
export type MembershipDocument = HydratedDocument<WorkspaceMembership>;

@Schema({ collection: 'workspaces', timestamps: true, versionKey: false })
export class Workspace {
  @Prop({ required: true, trim: true, maxlength: 120 })
  name!: string;

  @Prop({ trim: true, maxlength: 600, default: '' })
  description!: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  createdBy!: Types.ObjectId;

  @Prop({ required: true, enum: ['PUBLIC', 'INTERNAL', 'CONFIDENTIAL', 'HIGHLY_CONFIDENTIAL'], default: 'INTERNAL' })
  defaultClassification!: string;
}

@Schema({ collection: 'workspace_memberships', timestamps: false, versionKey: false })
export class WorkspaceMembership {
  @Prop({ type: SchemaTypes.ObjectId, ref: Workspace.name, required: true, index: true })
  workspaceId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true, enum: ['ADMIN', 'RESEARCHER', 'VIEWER'] })
  role!: 'ADMIN' | 'RESEARCHER' | 'VIEWER';

  @Prop({ required: true, enum: ['ACTIVE', 'DISABLED'], default: 'ACTIVE' })
  status!: 'ACTIVE' | 'DISABLED';

  @Prop({ default: () => new Date() })
  joinedAt!: Date;
}

export const WorkspaceSchema = SchemaFactory.createForClass(Workspace);
WorkspaceSchema.index({ createdBy: 1 });

export const WorkspaceMembershipSchema = SchemaFactory.createForClass(WorkspaceMembership);
WorkspaceMembershipSchema.index({ workspaceId: 1, userId: 1 }, { unique: true });
WorkspaceMembershipSchema.index({ userId: 1 });
WorkspaceMembershipSchema.index({ workspaceId: 1 });
