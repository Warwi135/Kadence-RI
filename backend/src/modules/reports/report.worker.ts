import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { Job } from 'bullmq';
import { ReportsService } from './reports.service.js';

@Processor('report-generation', { concurrency: 2 })
@Injectable()
export class ReportWorker extends WorkerHost {
  constructor(private readonly reports: ReportsService) {
    super();
  }

  async process(job: Job<{ reportId: string }>): Promise<void> {
    if (job.name !== 'generate') throw new Error(`Unknown report job: ${job.name}`);
    await this.reports.process(job.data.reportId);
  }
}
