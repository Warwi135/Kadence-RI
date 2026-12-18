import { Injectable } from '@nestjs/common';
import type { RetrievedPoint } from './vector-store.service.js';

@Injectable()
export class RerankerService {
  rerank(question: string, points: RetrievedPoint[], limit: number): RetrievedPoint[] {
    const queryTokens = new Set(question.toLocaleLowerCase('id-ID').match(/[\p{L}\p{N}]{2,}/gu) ?? []);
    const ranked = points.map((point) => {
      const content = typeof point.payload.text === 'string' ? point.payload.text : '';
      const sourceTokens = new Set(content.toLocaleLowerCase('id-ID').match(/[\p{L}\p{N}]{2,}/gu) ?? []);
      let overlap = 0;
      for (const token of queryTokens) if (sourceTokens.has(token)) overlap += 1;
      const lexicalScore = queryTokens.size > 0 ? overlap / queryTokens.size : 0;
      return { ...point, score: Math.min(1, point.score * 0.8 + lexicalScore * 0.2) };
    });
    return ranked.sort((left, right) => right.score - left.score).slice(0, limit);
  }
}
