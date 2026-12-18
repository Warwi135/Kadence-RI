import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface ChunkRecord {
  chunkId: string;
  chunkIndex: number;
  pageStart: number;
  pageEnd: number;
  section: string;
  contentType: 'paragraph' | 'table' | 'summary';
  text: string;
}

export interface ParsedDocument {
  documentId: string;
  pageCount: number;
  parserName: string;
  parserVersion: string;
  chunkerVersion: string;
  markdown: string;
  structuredJson: Record<string, unknown>;
  chunks: ChunkRecord[];
  ocrPages: number[];
  warnings: string[];
}

@Injectable()
export class ProcessorClientService {
  private readonly processorUrl: string;
  private readonly token: string;

  constructor(config: ConfigService) {
    this.processorUrl = config.getOrThrow<string>('PROCESSOR_URL').replace(/\/$/, '');
    this.token = config.getOrThrow<string>('INTERNAL_SERVICE_TOKEN');
  }

  async process(documentId: string, storageKey: string): Promise<ParsedDocument> {
    try {
      const response = await fetch(`${this.processorUrl}/v1/process`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-service-token': this.token },
        body: JSON.stringify({ document_id: documentId, storage_key: storageKey }),
        signal: AbortSignal.timeout(900000),
      });
      if (!response.ok) {
        const raw = await response.json().catch(() => ({})) as { errorCode?: string; message?: string; detail?: { errorCode?: string; message?: string } };
        const body = raw.detail ?? raw;
        throw new ServiceUnavailableException({
          errorCode: body.errorCode ?? 'PDF_PROCESSING_FAILED',
          message: body.message ?? 'Layanan pemrosesan dokumen gagal membaca PDF.',
        });
      }
      return await response.json() as ParsedDocument;
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      throw new ServiceUnavailableException({ errorCode: 'PROCESSOR_UNAVAILABLE', message: 'Layanan pemrosesan dokumen tidak dapat dijangkau.' });
    }
  }
}
