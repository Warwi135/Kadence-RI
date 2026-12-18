export interface UserSummary {
  id: string;
  email: string;
  name: string;
  role: 'ADMIN' | 'RESEARCHER' | 'VIEWER';
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  role: 'ADMIN' | 'RESEARCHER' | 'VIEWER';
}

export interface AuthContext {
  user: UserSummary;
  workspaces: WorkspaceSummary[];
}

export interface ResearchDocument {
  _id: string;
  title: string;
  fileName: string;
  industry: string;
  year: number | null;
  methodology: string;
  tags: string[];
  classification: 'PUBLIC' | 'INTERNAL' | 'CONFIDENTIAL' | 'HIGHLY_CONFIDENTIAL';
  status: 'UPLOADED' | 'PROCESSING' | 'READY' | 'FAILED' | 'DELETED';
  processingStage: string;
  processingProgress: number;
  processingHistory?: Array<{ stage: string; status: string; progress: number; message: string | null; at: string }>;
  pageCount: number;
  totalChunks: number;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Citation {
  documentId: string;
  title: string;
  fileName: string;
  page: number;
  pageEnd?: number;
  chunkId: string;
  snippet: string;
  sourceType: string;
  relevanceScore: number;
  evidenceStatus: string;
}

export interface DashboardOverview {
  metrics: {
    totalDocuments: number;
    readyDocuments: number;
    processingDocuments: number;
    failedDocuments: number;
    yearCoverage: number;
  };
  charts: Array<{ id: string; label: string; data: Array<{ label: string; value: number }> }>;
  recentDocuments: ResearchDocument[];
  generatedAt: string;
}

export interface ChatAnswer {
  sessionId: string;
  messageId: string;
  answer: string;
  citations: Citation[];
  limitations: string[];
  provider: string;
  model: string | null;
  usage: { inputTokens: number; outputTokens: number };
  latencyMs: number;
}

export interface ApiErrorPayload {
  statusCode: number;
  errorCode: string;
  message: string;
  requestId: string;
}
