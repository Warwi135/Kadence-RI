import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { CurrentUser } from '../../common/decorators.js';
import { StorageService } from '../storage/storage.service.js';
import { DocumentsService } from './documents.service.js';
import { ListDocumentsDto, UploadDocumentDto } from './documents.dto.js';

@ApiTags('documents')
@Controller('documents')
export class DocumentsController {
  constructor(private readonly documents: DocumentsService, private readonly storage: StorageService) {}

  @Post('upload')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Validasi PDF, simpan metadata, lalu masukkan ke antrean ingestion.' })
  @UseInterceptors(FileInterceptor('file', {
    storage: diskStorage({
      destination: (request, _file, callback) => {
        const root = path.resolve(process.env.STORAGE_ROOT ?? './storage');
        const directory = path.join(root, '.staging');
        mkdirSync(directory, { recursive: true });
        callback(null, directory);
      },
      filename: (_request, _file, callback) => callback(null, `${randomUUID()}.upload`),
    }),
    limits: { fileSize: Number(process.env.MAX_UPLOAD_BYTES ?? 52428800), files: 1 },
    fileFilter: (_request, file, callback) => {
      const isPdf = file.mimetype === 'application/pdf' && file.originalname.toLowerCase().endsWith('.pdf');
      callback(null, isPdf);
    },
  }))
  upload(@CurrentUser() user: AuthenticatedUser, @Body() dto: UploadDocumentDto, @UploadedFile() file: Express.Multer.File): Promise<Record<string, unknown>> {
    return this.documents.upload(user, dto, file);
  }

  @Get()
  @ApiOperation({ summary: 'Cari dokumen yang dapat diakses pengguna dengan filter dan pagination.' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListDocumentsDto): ReturnType<DocumentsService['list']> {
    return this.documents.list(user, query);
  }

  @Get(':id/related')
  @ApiOperation({ summary: 'Temukan dokumen READY terkait menggunakan metadata yang dapat diakses.' })
  related(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<Record<string, unknown>> {
    return this.documents.related(user, id);
  }

  @Get(':id/status')
  status(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<Record<string, unknown>> {
    return this.documents.status(user, id);
  }

  @Get(':id/pages/:page')
  page(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Param('page', ParseIntPipe) page: number): Promise<Record<string, unknown>> {
    return this.documents.pagePreview(user, id, page);
  }

  @Get(':id/file')
  async file(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Res() response: Response): Promise<void> {
    const result = await this.documents.file(user, id);
    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader('Content-Disposition', `inline; filename="${result.document.fileName.replace(/["\r\n]/g, '')}"`);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'private, no-store');
    const stream = this.storage.openReadStream(result.document.storageKeyOriginal);
    return new Promise<void>((resolve, reject) => {
      stream.once('error', reject);
      response.once('finish', resolve);
      stream.pipe(response);
    });
  }

  @Get(':id')
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<Record<string, unknown>> {
    return this.documents.findOne(user, id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Tombstone dokumen dan jadwalkan pembersihan file serta vector.' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<{ success: true; cleanupJobId: string }> {
    return this.documents.remove(user, id);
  }
}
