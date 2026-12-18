import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { CurrentUser } from '../../common/decorators.js';
import { DashboardService } from './dashboard.service.js';
import { AskDashboardDto } from './dashboard.dto.js';

@ApiTags('dashboard')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Ambil metrik agregat yang dibatasi workspace.' })
  overview(@CurrentUser() user: AuthenticatedUser, @Query('workspaceId') workspaceId: string): Promise<Record<string, unknown>> {
    return this.dashboard.overview(user, workspaceId);
  }

  @Post('ask')
  @ApiOperation({ summary: 'Jawab pertanyaan terbatas berdasarkan agregasi metadata workspace.' })
  ask(@CurrentUser() user: AuthenticatedUser, @Body() body: AskDashboardDto): Promise<Record<string, unknown>> {
    return this.dashboard.ask(user, body.workspaceId, body.question);
  }
}
