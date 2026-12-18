import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ResearchDocument, ResearchDocumentSchema } from '../documents/document.schema.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';
import { AuditController } from './audit.controller.js';
import { ProvidersModule } from '../providers/providers.module.js';

@Module({
  imports: [MongooseModule.forFeature([{ name: ResearchDocument.name, schema: ResearchDocumentSchema }]), PermissionsModule, AuditModule, ProvidersModule],
  controllers: [DashboardController, AuditController],
  providers: [DashboardService],
})
export class AnalyticsModule {}
