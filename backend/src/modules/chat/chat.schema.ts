import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type ChatSessionDocument = HydratedDocument<ChatSession>;
export type ChatMessageDocument = HydratedDocument<ChatMessage>;

@Schema({ collection: 'chat_sessions', timestamps: true, versionKey: false })
export class ChatSession {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Workspace', required: true, index: true })
  workspaceId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ trim: true, maxlength: 200, default: 'Percakapan baru' })
  title!: string;

  @Prop({ type: Object, default: {} })
  selectedFilters!: Record<string, unknown>;
}

@Schema({ collection: 'chat_messages', timestamps: { createdAt: true, updatedAt: false }, versionKey: false })
export class ChatMessage {
  @Prop({ type: SchemaTypes.ObjectId, ref: ChatSession.name, required: true, index: true })
  sessionId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Workspace', required: true, index: true })
  workspaceId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true, enum: ['USER', 'ASSISTANT'] })
  role!: 'USER' | 'ASSISTANT';

  @Prop({ required: true, maxlength: 20000 })
  content!: string;

  @Prop({ type: [Object], default: [] })
  citations!: Array<Record<string, unknown>>;

  @Prop({ type: String, default: null })
  provider!: string | null;

  @Prop({ type: String, default: null })
  modelName!: string | null;

  @Prop({ default: 0 })
  inputTokens!: number;

  @Prop({ default: 0 })
  outputTokens!: number;

  @Prop({ default: 0 })
  latencyMs!: number;

  @Prop({ type: String, default: null, enum: ['HELPFUL', 'NOT_HELPFUL', null] })
  feedback!: string | null;
}

export const ChatSessionSchema = SchemaFactory.createForClass(ChatSession);
ChatSessionSchema.index({ workspaceId: 1, userId: 1, updatedAt: -1 });

export const ChatMessageSchema = SchemaFactory.createForClass(ChatMessage);
ChatMessageSchema.index({ sessionId: 1, createdAt: 1 });
ChatMessageSchema.index({ workspaceId: 1, createdAt: -1 });
