import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { MongooseModule } from '@nestjs/mongoose';
import { EvaluationDataset, EvaluationDatasetSchema, EvaluationRun, EvaluationRunSchema } from './evaluation.schema.js';
import { EvaluationService } from './evaluation.service.js';
import { EvaluationController } from './evaluation.controller.js';
import { EvaluationWorker } from './evaluation.worker.js';
import { User, UserSchema } from '../users/user.schema.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { DocumentsModule } from '../documents/documents.module.js';
import { ChatModule } from '../chat/chat.module.js';
import { AuditModule } from '../audit/audit.module.js';

@Module({
  imports: [
    BullModule.registerQueue({ name: 'evaluation-runs' }),
    MongooseModule.forFeature([
      { name: EvaluationDataset.name, schema: EvaluationDatasetSchema },
      { name: EvaluationRun.name, schema: EvaluationRunSchema },
      { name: User.name, schema: UserSchema },
    ]),
    PermissionsModule,
    DocumentsModule,
    ChatModule,
    AuditModule,
  ],
  controllers: [EvaluationController],
  providers: [EvaluationService, EvaluationWorker],
})
export class EvaluationModule {}
