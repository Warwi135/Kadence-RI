import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { BullModule } from '@nestjs/bullmq';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import Joi from 'joi';
import { AuthModule } from './modules/auth/auth.module.js';
import { SessionGuard, CsrfGuard } from './common/guards.js';
import { HealthModule } from './modules/health/health.module.js';
import { PermissionsModule } from './modules/permissions/permissions.module.js';
import { StorageModule } from './modules/storage/storage.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { DocumentsModule } from './modules/documents/documents.module.js';
import { ChatModule } from './modules/chat/chat.module.js';
import { AnalyticsModule } from './modules/analytics/analytics.module.js';
import { ProvidersModule } from './modules/providers/providers.module.js';
import { IngestionModule } from './modules/ingestion/ingestion.module.js';
import { WorkspacesModule } from './modules/workspaces/workspaces.module.js';
import { InsightsModule } from './modules/insights/insights.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { EvaluationModule } from './modules/evaluation/evaluation.module.js';

const environmentSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
  NODE_VERSION: Joi.string().optional(),
  API_PORT: Joi.number().integer().min(1).max(65535).default(4000),
  MONGODB_URI: Joi.string().uri({ scheme: ['mongodb', 'mongodb+srv'] }).required(),
  REDIS_HOST: Joi.string().default('localhost'),
  REDIS_PORT: Joi.number().integer().min(1).max(65535).default(6379),
  QDRANT_URL: Joi.string().uri().required(),
  QDRANT_COLLECTION: Joi.string().min(1).default('kadence_chunks_v1'),
  PROCESSOR_URL: Joi.string().uri().required(),
  INTERNAL_SERVICE_TOKEN: Joi.string().min(32).required(),
  STORAGE_ROOT: Joi.string().min(1).default('./storage'),
  MAX_UPLOAD_BYTES: Joi.number().integer().min(1024).default(52428800),
  MAX_DOCUMENT_PAGES: Joi.number().integer().min(1).default(500),
  SESSION_TTL_HOURS: Joi.number().integer().min(1).max(168).default(12),
  COOKIE_SECURE: Joi.string().valid('true', 'false').default('false'),
  FRONTEND_ORIGIN: Joi.string().default('http://localhost:3000,http://127.0.0.1:3000'),
  BOOTSTRAP_ADMIN_EMAIL: Joi.string().email().optional(),
  BOOTSTRAP_ADMIN_PASSWORD: Joi.string().min(12).optional(),
  BOOTSTRAP_WORKSPACE_NAME: Joi.string().min(2).max(120).default('Kadence Research'),
  LLM_PROVIDER: Joi.string().valid('ollama', 'gemini').default('ollama'),
  LLM_MODEL: Joi.string().min(1).default('qwen2.5:3b'),
  LLM_MAX_OUTPUT_TOKENS: Joi.number().integer().min(128).max(4096).default(512),
  LLM_PROVIDER_TIMEOUT_MS: Joi.number().integer().min(10000).max(300000).default(180000),
  OLLAMA_BASE_URL: Joi.string().uri().default('http://localhost:11434'),
  EMBEDDING_PROVIDER: Joi.string().valid('ollama', 'gemini').default('ollama'),
  EMBEDDING_MODEL: Joi.string().min(1).default('nomic-embed-text'),
  GEMINI_API_KEY: Joi.string().allow('').default(''),
  GEMINI_MODEL: Joi.string().min(1).default('gemini-3.8-flash'),
  GEMINI_EMBEDDING_MODEL: Joi.string().min(1).default('gemini-embedding-001'),
  GEMINI_ALLOWED_CLASSIFICATIONS: Joi.string().default('PUBLIC'),
  RAG_MAX_CONTEXT_CHARS: Joi.number().integer().min(1000).default(10000),
  RAG_MIN_RELEVANCE_SCORE: Joi.number().min(0).max(1).default(0.12),
  PROCESSING_CONCURRENCY: Joi.number().integer().min(1).max(8).default(2),
  DOCLING_OCR_ENABLED: Joi.string().valid('true', 'false').default('true'),
}).unknown(true);

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../.env', '.env'], validationSchema: environmentSchema }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ uri: config.getOrThrow<string>('MONGODB_URI'), autoIndex: config.get('NODE_ENV') !== 'production' }),
    }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ connection: { host: config.get<string>('REDIS_HOST'), port: config.get<number>('REDIS_PORT') } }),
    }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }]),
    AuthModule,
    PermissionsModule,
    StorageModule,
    AuditModule,
    ProvidersModule,
    IngestionModule,
    DocumentsModule,
    ChatModule,
    AnalyticsModule,
    HealthModule,
    WorkspacesModule,
    InsightsModule,
    ReportsModule,
    EvaluationModule,
  ],
  providers: [
    { provide: APP_GUARD, useExisting: SessionGuard },
    { provide: APP_GUARD, useExisting: CsrfGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
