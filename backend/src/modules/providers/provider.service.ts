import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ProviderPolicyService } from './provider-policy.service.js';
import type { DocumentClassification } from '../documents/document.schema.js';

export interface EmbeddingResult {
  vectors: number[][];
  provider: string;
  model: string;
  version: string;
}

export interface GenerationResult {
  content: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

@Injectable()
export class ProviderService {
  constructor(private readonly config: ConfigService, private readonly policy: ProviderPolicyService) {}

  async embed(texts: string[], classifications: DocumentClassification[]): Promise<EmbeddingResult> {
    const provider = this.policy.provider('embedding');
    this.policy.assertAllowed(provider, classifications);
    const model = this.policy.model(provider, 'embedding');
    const vectors = provider === 'ollama' ? await this.embedOllama(texts, model) : await this.embedGemini(texts, model);
    if (vectors.length !== texts.length || vectors.some((vector) => vector.length === 0 || vector.some((value) => !Number.isFinite(value)))) {
      throw new ServiceUnavailableException({ errorCode: 'INVALID_EMBEDDING_RESPONSE', message: 'Provider embedding mengembalikan vektor yang tidak valid.' });
    }
    return { vectors, provider, model, version: model };
  }

  async generate(systemPrompt: string, userPrompt: string, classifications: DocumentClassification[]): Promise<GenerationResult> {
    const provider = this.policy.provider('generation');
    this.policy.assertAllowed(provider, classifications);
    const model = this.policy.model(provider, 'generation');
    return provider === 'ollama'
      ? this.generateOllama(systemPrompt, userPrompt, model)
      : this.generateGemini(systemPrompt, userPrompt, model);
  }

  private async embedOllama(texts: string[], model: string): Promise<number[][]> {
    const baseUrl = this.config.get<string>('OLLAMA_BASE_URL', 'http://localhost:11434').replace(/\/$/, '');
    const response = await this.request(`${baseUrl}/api/embed`, { model, input: texts, truncate: false });
    const body = await response.json() as { embeddings?: number[][] };
    if (!Array.isArray(body.embeddings)) throw new ServiceUnavailableException({ errorCode: 'EMBEDDING_PROVIDER_ERROR', message: 'Ollama tidak mengembalikan embedding.' });
    return body.embeddings;
  }

  private async embedGemini(texts: string[], model: string): Promise<number[][]> {
    const apiKey = this.config.getOrThrow<string>('GEMINI_API_KEY');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:batchEmbedContents`;
    const requests = texts.map((text) => ({ model: `models/${model}`, content: { parts: [{ text }] } }));
    const response = await this.request(url, { requests }, { 'x-goog-api-key': apiKey });
    const body = await response.json() as { embeddings?: Array<{ values?: number[] }> };
    return (body.embeddings ?? []).map((embedding) => embedding.values ?? []);
  }

  private async generateOllama(systemPrompt: string, userPrompt: string, model: string): Promise<GenerationResult> {
    const baseUrl = this.config.get<string>('OLLAMA_BASE_URL', 'http://localhost:11434').replace(/\/$/, '');
    const response = await this.request(`${baseUrl}/api/chat`, {
      model,
      messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
      stream: false,
      format: {
        type: 'object',
        properties: {
          answer: { type: 'string' },
          usedEvidence: { type: 'array', items: { type: 'string' } },
          limitations: { type: 'array', items: { type: 'string' } },
          conflicts: { type: 'array', items: { type: 'string' } },
        },
        required: ['answer', 'usedEvidence', 'limitations', 'conflicts'],
        additionalProperties: false,
      },
      options: {
        temperature: 0.1,
        num_predict: this.config.get<number>('LLM_MAX_OUTPUT_TOKENS', 512),
      },
    });
    const body = await response.json() as { message?: { content?: string }; prompt_eval_count?: number; eval_count?: number };
    return {
      content: body.message?.content ?? '',
      provider: 'ollama',
      model,
      inputTokens: body.prompt_eval_count ?? 0,
      outputTokens: body.eval_count ?? 0,
    };
  }

  private async generateGemini(systemPrompt: string, userPrompt: string, model: string): Promise<GenerationResult> {
    const apiKey = this.config.getOrThrow<string>('GEMINI_API_KEY');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const response = await this.request(url, {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        maxOutputTokens: this.config.get<number>('LLM_MAX_OUTPUT_TOKENS', 512),
      },
    }, { 'x-goog-api-key': apiKey });
    const body = await response.json() as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };
    return {
      content: body.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('') ?? '',
      provider: 'gemini',
      model,
      inputTokens: body.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: body.usageMetadata?.candidatesTokenCount ?? 0,
    };
  }

  private async request(url: string, body: unknown, additionalHeaders: Record<string, string> = {}): Promise<Response> {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...additionalHeaders },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.config.get<number>('LLM_PROVIDER_TIMEOUT_MS', 180000)),
      });
      if (!response.ok) throw new ServiceUnavailableException({ errorCode: 'AI_PROVIDER_UNAVAILABLE', message: `Provider AI tidak tersedia (HTTP ${response.status}).` });
      return response;
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      throw new ServiceUnavailableException({ errorCode: 'AI_PROVIDER_UNAVAILABLE', message: 'Provider AI tidak dapat dijangkau. Periksa koneksi dan ketersediaan model.' });
    }
  }
}
