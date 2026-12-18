import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { CurrentUser } from '../../common/decorators.js';
import { CreateEvaluationDatasetDto, ReviewEvaluationDto, StartEvaluationDto } from './evaluation.dto.js';
import { EvaluationService } from './evaluation.service.js';

@ApiTags('evaluation')
@Controller('evaluation')
export class EvaluationController {
  constructor(private readonly evaluation: EvaluationService) {}

  @Post('datasets')
  @ApiOperation({ summary: 'Simpan golden question dataset untuk workspace.' })
  createDataset(@CurrentUser() user: AuthenticatedUser, @Body() body: CreateEvaluationDatasetDto): Promise<Record<string, unknown>> {
    return this.evaluation.createDataset(user, body);
  }

  @Get('datasets')
  listDatasets(@CurrentUser() user: AuthenticatedUser, @Query('workspaceId') workspaceId: string): Promise<Record<string, unknown>> {
    return this.evaluation.listDatasets(user, workspaceId);
  }

  @Post('runs')
  @ApiOperation({ summary: 'Jalankan benchmark dengan konfigurasi yang tersimpan.' })
  startRun(@CurrentUser() user: AuthenticatedUser, @Body() body: StartEvaluationDto): Promise<{ runId: string; status: string }> {
    return this.evaluation.startRun(user, body);
  }

  @Get('runs')
  listRuns(@CurrentUser() user: AuthenticatedUser, @Query('workspaceId') workspaceId: string): Promise<Record<string, unknown>> {
    return this.evaluation.listRuns(user, workspaceId);
  }

  @Get('runs/:id')
  getRun(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<Record<string, unknown>> {
    return this.evaluation.getRun(user, id);
  }

  @Patch('runs/:id/review')
  @ApiOperation({ summary: 'Simpan peninjauan manusia atas hasil evaluasi.' })
  review(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() body: ReviewEvaluationDto): Promise<Record<string, unknown>> {
    return this.evaluation.review(user, id, body);
  }
}
