import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Insight, InsightSchema } from './insight.schema.js';
import { InsightsController } from './insights.controller.js';
import { InsightsService } from './insights.service.js';
import { ChatModule } from '../chat/chat.module.js';
import { DocumentsModule } from '../documents/documents.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';

@Module({
  imports: [MongooseModule.forFeature([{ name: Insight.name, schema: InsightSchema }]), ChatModule, DocumentsModule, PermissionsModule],
  controllers: [InsightsController],
  providers: [InsightsService],
})
export class InsightsModule {}
