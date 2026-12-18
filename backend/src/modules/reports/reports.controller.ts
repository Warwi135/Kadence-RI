import { Body, Controller, Get, Param, Patch, Post, Query, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { CurrentUser } from '../../common/decorators.js';
import { GenerateReportDto, ListReportsDto, UpdateReportDto } from './reports.dto.js';
import { ReportsService } from './reports.service.js';

@ApiTags('reports')
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Post('generate')
  @ApiOperation({ summary: 'Buat report draft dari evidence dokumen yang diizinkan.' })
  generate(@CurrentUser() user: AuthenticatedUser, @Body() body: GenerateReportDto): Promise<{ reportId: string; status: string }> {
    return this.reports.generate(user, body);
  }

  @Get()
  @ApiOperation({ summary: 'Daftar report workspace dengan sumber yang masih dapat diakses.' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListReportsDto, @Query('page') page = '1', @Query('limit') limit = '20'): Promise<Record<string, unknown>> {
    return this.reports.list(user, query, Math.max(1, Number(page) || 1), Math.min(100, Math.max(1, Number(limit) || 20)));
  }

  @Get(':id/export')
  @ApiOperation({ summary: 'Ekspor draft terotorisasi ke PDF, DOCX, atau PPTX.' })
  async export(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Query('format') format: string): Promise<StreamableFile> {
    const exported = await this.reports.export(user, id, format);
    return new StreamableFile(exported.buffer, { type: exported.contentType, disposition: `attachment; filename="${exported.filename}"` });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Ambil report draft, status, sumber, dan evidence.' })
  async get(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<Record<string, unknown>> {
    const report = await this.reports.get(user, id);
    const { storageKey, ...value } = report.toObject();
    void storageKey;
    return { report: value };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Simpan perubahan draft yang ditinjau pengguna.' })
  update(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() body: UpdateReportDto): Promise<Record<string, unknown>> {
    return this.reports.update(user, id, body);
  }
}
