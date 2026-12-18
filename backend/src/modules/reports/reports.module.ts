import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { MongooseModule } from '@nestjs/mongoose';
import { Report, ReportSchema } from './report.schema.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';
import { ReportWorker } from './report.worker.js';
import { User, UserSchema } from '../users/user.schema.js';
import { DocumentsModule } from '../documents/documents.module.js';
import { ChatModule } from '../chat/chat.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { AuditModule } from '../audit/audit.module.js';

@Module({
  imports: [
    BullModule.registerQueue({ name: 'report-generation' }),
    MongooseModule.forFeature([{ name: Report.name, schema: ReportSchema }, { name: User.name, schema: UserSchema }]),
    DocumentsModule,
    ChatModule,
    PermissionsModule,
    StorageModule,
    AuditModule,
  ],
  controllers: [ReportsController],
  providers: [ReportsService, ReportWorker],
})
export class ReportsModule {}
