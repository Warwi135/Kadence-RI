import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { DocumentClassification } from '../documents/document.schema.js';

const classificationRank: Record<DocumentClassification, number> = {
  PUBLIC: 0,
  INTERNAL: 1,
  CONFIDENTIAL: 2,
  HIGHLY_CONFIDENTIAL: 3,
};

@Injectable()
export class ProviderPolicyService {
  constructor(private readonly config: ConfigService) {}

  assertAllowed(provider: string, classifications: DocumentClassification[]): void {
    if (provider === 'ollama') return;
    const allowed = new Set(this.config.get<string>('GEMINI_ALLOWED_CLASSIFICATIONS', 'PUBLIC').split(',').map((value) => value.trim().toUpperCase()));
    const denied = classifications.filter((classification) => !allowed.has(classification) || classificationRank[classification] >= classificationRank.CONFIDENTIAL);
    if (provider !== 'gemini' || denied.length > 0) {
      throw new ForbiddenException({ errorCode: 'PROVIDER_POLICY_BLOCKED', message: 'Kebijakan workspace tidak mengizinkan konten ini dikirim ke provider eksternal.' });
    }
    if (!this.config.get<string>('GEMINI_API_KEY')) {
      throw new ForbiddenException({ errorCode: 'PROVIDER_NOT_CONFIGURED', message: 'Kunci provider Gemini belum dikonfigurasi.' });
    }
  }

  model(provider: 'ollama' | 'gemini', purpose: 'generation' | 'embedding'): string {
    if (purpose === 'generation') return provider === 'ollama' ? this.config.get<string>('LLM_MODEL', 'qwen2.5:3b') : this.config.get<string>('GEMINI_MODEL', 'gemini-3.8-flash');
    return provider === 'ollama' ? this.config.get<string>('EMBEDDING_MODEL', 'nomic-embed-text') : this.config.get<string>('GEMINI_EMBEDDING_MODEL', 'gemini-embedding-001');
  }

  provider(purpose: 'generation' | 'embedding'): 'ollama' | 'gemini' {
    return purpose === 'generation'
      ? this.config.get<'ollama' | 'gemini'>('LLM_PROVIDER', 'ollama')
      : this.config.get<'ollama' | 'gemini'>('EMBEDDING_PROVIDER', 'ollama');
  }

  summary(): Record<string, unknown> {
    const configuredClassifications = this.config.get<string>('GEMINI_ALLOWED_CLASSIFICATIONS', 'PUBLIC').split(',').map((value) => value.trim().toUpperCase()).filter((value): value is DocumentClassification => value in classificationRank);
    const allowedExternalClassifications = Array.from(new Set(configuredClassifications.filter((value) => classificationRank[value] < classificationRank.CONFIDENTIAL)));
    const generationProvider = this.provider('generation');
    const embeddingProvider = this.provider('embedding');
    return {
      generation: { provider: generationProvider, model: this.model(generationProvider, 'generation') },
      embedding: { provider: embeddingProvider, model: this.model(embeddingProvider, 'embedding') },
      externalProvider: {
        name: 'gemini',
        configured: Boolean(this.config.get<string>('GEMINI_API_KEY')),
        allowedClassifications: allowedExternalClassifications,
        blockedClassifications: ['CONFIDENTIAL', 'HIGHLY_CONFIDENTIAL'],
      },
      localProvider: { name: 'ollama', baseUrl: this.config.get<string>('OLLAMA_BASE_URL', 'http://localhost:11434') },
    };
  }
}
