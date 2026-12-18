import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { MongooseModule } from '@nestjs/mongoose';
import { ProvidersModule } from '../providers/providers.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { ResearchDocument, ResearchDocumentSchema } from '../documents/document.schema.js';
import { ProcessingJob, ProcessingJobSchema } from './processing-job.schema.js';
import { ProcessorClientService } from './processor-client.service.js';
import { IngestionService } from './ingestion.service.js';
import { IngestionWorker } from './ingestion.worker.js';
import { IngestionQueueService } from './ingestion-queue.service.js';

@Module({
  imports: [
    BullModule.registerQueue({ name: 'document-processing' }),
    MongooseModule.forFeature([
      { name: ResearchDocument.name, schema: ResearchDocumentSchema },
      { name: ProcessingJob.name, schema: ProcessingJobSchema },
    ]),
    ProvidersModule,
    StorageModule,
    AuditModule,
  ],
  providers: [ProcessorClientService, IngestionService, IngestionWorker, IngestionQueueService],
  exports: [IngestionQueueService, IngestionService],
})
export class IngestionModule {}
