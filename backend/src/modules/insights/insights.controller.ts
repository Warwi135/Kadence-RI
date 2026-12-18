import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { CurrentUser } from '../../common/decorators.js';
import { CompareStudiesDto, ListInsightsDto } from './insights.dto.js';
import { InsightsService } from './insights.service.js';

@ApiTags('insights')
@Controller('insights')
export class InsightsController {
  constructor(private readonly insights: InsightsService) {}

  @Post('compare')
  @ApiOperation({ summary: 'Bandingkan laporan dengan menjaga konteks metodologi dan evidence.' })
  compare(@CurrentUser() user: AuthenticatedUser, @Body() body: CompareStudiesDto): Promise<Record<string, unknown>> {
    return this.insights.compare(user, body);
  }

  @Get()
  @ApiOperation({ summary: 'Daftar insight tersimpan yang sumbernya masih dapat diakses.' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListInsightsDto, @Query('page') page = '1', @Query('limit') limit = '20'): Promise<Record<string, unknown>> {
    return this.insights.list(user, query, Math.max(1, Number(page) || 1), Math.min(100, Math.max(1, Number(limit) || 20)));
  }
}
