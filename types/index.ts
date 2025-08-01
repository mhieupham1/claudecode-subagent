// Core document types
export interface Document {
  id: string;
  filename: string;
  content: string;
  metadata: DocumentMetadata;
  chunks: DocumentChunk[];
  createdAt: Date;
  updatedAt: Date;
}

export interface DocumentMetadata {
  size: number;
  type: string;
  pageCount?: number;
  author?: string;
  title?: string;
  language?: string;
  summary?: string;
}

export interface DocumentChunk {
  id: string;
  documentId: string;
  content: string;
  embedding?: number[];
  metadata: ChunkMetadata;
  index: number;
}

export interface ChunkMetadata {
  startIndex: number;
  endIndex: number;
  pageNumber?: number;
  section?: string;
  wordCount: number;
  tokenCount?: number;
}

// RAG pipeline types
export interface EmbeddingRequest {
  text: string;
  model?: string;
}

export interface EmbeddingResponse {
  embedding: number[];
  tokenCount: number;
}

export interface SearchQuery {
  query: string;
  topK?: number;
  threshold?: number;
  filter?: Record<string, any>;
}

export interface SearchResult {
  id: string;
  content: string;
  score: number;
  metadata: ChunkMetadata & DocumentMetadata;
  documentId: string;
}

export interface RAGResponse {
  answer: string;
  sources: SearchResult[];
  confidence: number;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

// API request/response types
export interface UploadDocumentRequest {
  file: File;
  metadata?: Partial<DocumentMetadata>;
}

export interface UploadDocumentResponse {
  success: boolean;
  documentId?: string;
  message: string;
  error?: string;
}

export interface ProcessDocumentRequest {
  documentId: string;
  chunkSize?: number;
  overlap?: number;
}

export interface ProcessDocumentResponse {
  success: boolean;
  chunksCreated: number;
  embeddingsGenerated: number;
  message: string;
  error?: string;
}

export interface QueryRequest {
  query: string;
  topK?: number;
  includeMetadata?: boolean;
  rerank?: boolean;
}

export interface QueryResponse {
  success: boolean;
  data?: RAGResponse;
  error?: string;
  message: string;
}

// UI component types
export interface LoadingState {
  isLoading: boolean;
  message?: string;
  progress?: number;
}

export interface ErrorState {
  hasError: boolean;
  message?: string;
  code?: string;
}

export interface FileUploadState {
  file: File | null;
  uploading: boolean;
  processing: boolean;
  progress: number;
  error: string | null;
  success: boolean;
}

export interface QueryState {
  query: string;
  isQuerying: boolean;
  result: RAGResponse | null;
  error: string | null;
  history: QueryHistoryItem[];
}

export interface QueryHistoryItem {
  id: string;
  query: string;
  response: RAGResponse;
  timestamp: Date;
}

// Configuration types
export interface OpenAIConfig {
  apiKey: string;
  model: string;
  maxTokens: number;
  temperature: number;
}

export interface PineconeConfig {
  apiKey: string;
  environment: string;
  indexName: string;
  dimension: number;
}

export interface CohereConfig {
  apiKey: string;
  model: string;
}

export interface RedisConfig {
  url: string;
  ttl: number;
}

export interface RAGConfig {
  openai: OpenAIConfig;
  pinecone: PineconeConfig;
  cohere: CohereConfig;
  redis?: RedisConfig;
  chunkSize: number;
  chunkOverlap: number;
  embeddingModel: string;
  maxRetries: number;
}

// Utility types
export type DocumentStatus = 'uploaded' | 'processing' | 'processed' | 'error';
export type SupportedFileType = 'pdf' | 'txt' | 'docx' | 'md';
export type EmbeddingModel = 'text-embedding-ada-002' | 'text-embedding-3-small' | 'text-embedding-3-large';
export type ChatModel = 'gpt-3.5-turbo' | 'gpt-4' | 'gpt-4-turbo-preview';

// Error types
export class RAGError extends Error {
  code: string;
  statusCode: number;
  
  constructor(message: string, code: string, statusCode: number = 500) {
    super(message);
    this.name = 'RAGError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export class DocumentProcessingError extends RAGError {
  constructor(message: string, statusCode: number = 400) {
    super(message, 'DOCUMENT_PROCESSING_ERROR', statusCode);
    this.name = 'DocumentProcessingError';
  }
}

export class EmbeddingError extends RAGError {
  constructor(message: string, statusCode: number = 500) {
    super(message, 'EMBEDDING_ERROR', statusCode);
    this.name = 'EmbeddingError';
  }
}

export class QueryError extends RAGError {
  constructor(message: string, statusCode: number = 400) {
    super(message, 'QUERY_ERROR', statusCode);
    this.name = 'QueryError';
  }
}