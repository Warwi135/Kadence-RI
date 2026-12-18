import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { IngestionService } from './ingestion.service.js';

@Injectable()
export class IngestionQueueService {
  constructor(@InjectQueue('document-processing') private readonly queue: Queue, private readonly ingestion: IngestionService) {}

  async enqueueDocument(task: { documentId: string; workspaceId: string; storageKey: string }): Promise<string> {
    const jobId = `ingest-${task.documentId}`;
    await this.ingestion.createJobRecord(task, jobId, 'queued');
    try {
      await this.queue.add('ingest', task, { jobId, attempts: 3, backoff: { type: 'exponential', delay: 2000 }, removeOnComplete: 200, removeOnFail: 500 });
      return jobId;
    } catch (error) {
      await this.ingestion.setQueued(task.documentId, jobId);
      throw error;
    }
  }

  async enqueueCleanup(task: { documentId: string; workspaceId: string; storageKey?: string }): Promise<string> {
    const jobId = `cleanup-${task.documentId}`;
    await this.ingestion.createJobRecord(task, jobId, 'cleanup');
    await this.queue.add('cleanup', task, { jobId, attempts: 5, backoff: { type: 'exponential', delay: 1000 }, removeOnComplete: 200, removeOnFail: 500 });
    return jobId;
  }
}
