import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { Job } from 'bullmq';
import { IngestionService } from './ingestion.service.js';

interface QueueTask {
  documentId: string;
  workspaceId: string;
  storageKey?: string;
}

@Processor('document-processing', { concurrency: 2 })
@Injectable()
export class IngestionWorker extends WorkerHost {
  constructor(private readonly ingestion: IngestionService) {
    super();
  }

  async process(job: Job<QueueTask>): Promise<void> {
    const maxAttempts = job.opts.attempts ?? 3;
    if (job.name === 'ingest') {
      await this.ingestion.processDocument(job.data, job.id ?? job.data.documentId, job.attemptsMade, maxAttempts);
      return;
    }
    if (job.name === 'cleanup') {
      await this.ingestion.cleanupDocument(job.data, job.id ?? `cleanup-${job.data.documentId}`);
      return;
    }
    throw new Error(`Unknown document processing job: ${job.name}`);
  }
}
