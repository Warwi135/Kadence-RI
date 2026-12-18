import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ChatMessage, ChatMessageSchema, ChatSession, ChatSessionSchema } from './chat.schema.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';
import { DocumentsModule } from '../documents/documents.module.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { AuditModule } from '../audit/audit.module.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ChatMessage.name, schema: ChatMessageSchema },
      { name: ChatSession.name, schema: ChatSessionSchema },
    ]),
    DocumentsModule,
    ProvidersModule,
    AuditModule,
  ],
  controllers: [ChatController],
  providers: [ChatService],
  exports: [ChatService],
})
export class ChatModule {}
