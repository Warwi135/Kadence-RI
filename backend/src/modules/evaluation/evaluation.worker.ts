import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { Job } from 'bullmq';
import { EvaluationService } from './evaluation.service.js';

@Processor('evaluation-runs', { concurrency: 1 })
@Injectable()
export class EvaluationWorker extends WorkerHost {
  constructor(private readonly evaluation: EvaluationService) {
    super();
  }

  async process(job: Job<{ runId: string }>): Promise<void> {
    if (job.name !== 'run') throw new Error(`Unknown evaluation job: ${job.name}`);
    await this.evaluation.process(job.data.runId);
  }
}
