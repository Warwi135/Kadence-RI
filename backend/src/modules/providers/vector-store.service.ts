import { ConflictException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { stablePointId } from '../../common/security.js';
import type { ChunkRecord } from '../ingestion/processor-client.service.js';

export interface SparseVector {
  indices: number[];
  values: number[];
}

export interface RetrievedPoint {
  id: string;
  score: number;
  payload: Record<string, unknown>;
}

@Injectable()
export class VectorStoreService {
  private readonly baseUrl: string;
  private readonly collection: string;

  constructor(config: ConfigService) {
    this.baseUrl = config.getOrThrow<string>('QDRANT_URL').replace(/\/$/, '');
    this.collection = config.get<string>('QDRANT_COLLECTION', 'kadence_chunks_v1');
  }

  async upsertChunks(
    workspaceId: string,
    documentId: string,
    chunks: ChunkRecord[],
    embeddings: number[][],
    metadata: { title: string; fileName: string; industry: string; year: number | null; methodology: string; tags: string[]; classification: string; parserVersion: string; chunkerVersion: string; embeddingVersion: string },
  ): Promise<void> {
    if (chunks.length !== embeddings.length || chunks.length === 0) throw new ConflictException({ errorCode: 'CHUNK_EMBEDDING_MISMATCH', message: 'Jumlah chunk dan embedding tidak cocok.' });
    await this.ensureCollection(embeddings[0].length);
    const points = chunks.map((chunk, index) => ({
      id: stablePointId(`${documentId}:${chunk.chunkId}`),
      vector: { dense: embeddings[index], lexical: toSparseVector(chunk.text) },
      payload: {
        workspaceId,
        documentId,
        chunkId: chunk.chunkId,
        chunkIndex: chunk.chunkIndex,
        title: metadata.title,
        fileName: metadata.fileName,
        industry: metadata.industry,
        year: metadata.year,
        methodology: metadata.methodology,
        tags: metadata.tags,
        classification: metadata.classification,
        page: chunk.pageStart,
        pageEnd: chunk.pageEnd,
        section: chunk.section,
        contentType: chunk.contentType,
        text: chunk.text,
        parserVersion: metadata.parserVersion,
        chunkerVersion: metadata.chunkerVersion,
        embeddingVersion: metadata.embeddingVersion,
      },
    }));
    await this.request(`/collections/${encodeURIComponent(this.collection)}/points?wait=true`, { points }, 'PUT');
  }

  async searchDense(vector: number[], workspaceId: string, documentIds: string[], limit: number): Promise<RetrievedPoint[]> {
    return this.search('dense', vector, workspaceId, documentIds, limit);
  }

  async searchSparse(vector: SparseVector, workspaceId: string, documentIds: string[], limit: number): Promise<RetrievedPoint[]> {
    return this.search('lexical', vector, workspaceId, documentIds, limit);
  }

  async deleteDocument(documentId: string): Promise<void> {
    const collection = await fetch(`${this.baseUrl}/collections/${encodeURIComponent(this.collection)}`, { signal: AbortSignal.timeout(10000) });
    if (collection.status === 404) return;
    if (!collection.ok) throw new ServiceUnavailableException({ errorCode: 'VECTOR_STORE_UNAVAILABLE', message: 'Qdrant belum dapat diakses.' });
    await this.request(`/collections/${encodeURIComponent(this.collection)}/points/delete?wait=true`, {
      filter: { must: [{ key: 'documentId', match: { value: documentId } }] },
    }, 'POST');
  }

  private async search(using: string, vector: number[] | SparseVector, workspaceId: string, documentIds: string[], limit: number): Promise<RetrievedPoint[]> {
    if (documentIds.length === 0) return [];
    const response = await this.request(`/collections/${encodeURIComponent(this.collection)}/points/query`, {
      query: vector,
      using,
      limit,
      with_payload: true,
      filter: {
        must: [
          { key: 'workspaceId', match: { value: workspaceId } },
          { key: 'documentId', match: { any: documentIds } },
        ],
      },
    });
    const body = await response.json() as { result?: { points?: Array<{ id: string | number; score?: number; payload?: Record<string, unknown> }> } };
    return (body.result?.points ?? []).map((point) => ({ id: String(point.id), score: point.score ?? 0, payload: point.payload ?? {} }));
  }

  private async ensureCollection(dimension: number): Promise<void> {
    const collectionPath = `/collections/${encodeURIComponent(this.collection)}`;
    const current = await fetch(`${this.baseUrl}${collectionPath}`, { signal: AbortSignal.timeout(10000) });
    if (current.ok) {
      const body = await current.json() as { result?: { config?: { params?: { vectors?: Record<string, { size?: number }> | { size?: number } } } } };
      const vectors = body.result?.config?.params?.vectors;
      const dense = vectors && 'dense' in vectors ? vectors.dense : undefined;
      if (dense?.size && dense.size !== dimension) {
        throw new ConflictException({ errorCode: 'VECTOR_DIMENSION_MISMATCH', message: 'Dimensi embedding berubah. Buat collection versi baru sebelum mengindeks model ini.' });
      }
      return;
    }
    if (current.status !== 404) throw new ServiceUnavailableException({ errorCode: 'VECTOR_STORE_UNAVAILABLE', message: 'Qdrant belum dapat diakses.' });
    await this.request(collectionPath, {
      vectors: { dense: { size: dimension, distance: 'Cosine' } },
      sparse_vectors: { lexical: { modifier: 'idf' } },
      optimizers_config: { indexing_threshold: 20000 },
    }, 'PUT');
    const indexes = ['workspaceId', 'documentId', 'industry', 'year', 'methodology', 'classification', 'contentType'];
    await Promise.all(indexes.map((field) => this.request(`${collectionPath}/index`, { field_name: field, field_schema: field === 'year' ? 'integer' : 'keyword' }, 'PUT').catch(() => undefined)));
  }

  private async request(path: string, body: unknown, method = 'POST'): Promise<Response> {
    try {
      const response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw new ServiceUnavailableException({ errorCode: 'VECTOR_STORE_ERROR', message: `Qdrant mengembalikan HTTP ${response.status}.` });
      return response;
    } catch (error) {
      if (error instanceof ServiceUnavailableException || error instanceof ConflictException) throw error;
      throw new ServiceUnavailableException({ errorCode: 'VECTOR_STORE_UNAVAILABLE', message: 'Qdrant tidak dapat dijangkau.' });
    }
  }
}

export const toSparseVector = (text: string): SparseVector => {
  const weights = new Map<number, number>();
  const tokens = text.toLocaleLowerCase('id-ID').match(/[\p{L}\p{N}]{2,}/gu) ?? [];
  for (const token of tokens) {
    let hash = 2166136261;
    for (let index = 0; index < token.length; index += 1) hash = Math.imul(hash ^ token.charCodeAt(index), 16777619);
    const termId = hash >>> 0;
    weights.set(termId, (weights.get(termId) ?? 0) + 1);
  }
  const entries = Array.from(weights.entries()).sort((left, right) => left[0] - right[0]);
  return { indices: entries.map(([index]) => index), values: entries.map(([, count]) => 1 + Math.log(count)) };
};
