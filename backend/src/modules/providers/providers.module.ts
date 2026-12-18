import { Module } from '@nestjs/common';
import { ProviderPolicyService } from './provider-policy.service.js';
import { ProviderService } from './provider.service.js';
import { VectorStoreService } from './vector-store.service.js';
import { RerankerService } from './reranker.service.js';

@Module({ providers: [ProviderPolicyService, ProviderService, VectorStoreService, RerankerService], exports: [ProviderPolicyService, ProviderService, VectorStoreService, RerankerService] })
export class ProvidersModule {}
