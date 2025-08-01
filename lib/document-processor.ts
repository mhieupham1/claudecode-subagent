import { Document, DocumentMetadata, DocumentChunk, ProcessDocumentRequest, ProcessDocumentResponse } from '@/types';
import { extractTextFromFile, cleanText, detectLanguage, generateTextSummary, getTextStatistics } from '@/utils/text-processing';
import { chunkText } from '@/utils/chunking';
import { generateChunkEmbeddings } from './embeddings';
import { storeChunks } from './pinecone';
import { v4 as uuidv4 } from 'uuid';

/**
 * Document processing pipeline for RAG system
 */

export interface DocumentProcessingOptions {
  chunkSize: number;
  chunkOverlap: number;
  embeddingProvider: 'openai' | 'cohere';
  embeddingModel: string;
  indexName: string;
  cleanText: boolean;
  generateSummary: boolean;
  detectLanguage: boolean;
}

export const DEFAULT_PROCESSING_OPTIONS: DocumentProcessingOptions = {
  chunkSize: 1000,
  chunkOverlap: 200,
  embeddingProvider: 'openai',
  embeddingModel: 'text-embedding-3-small',
  indexName: 'rag-documents',
  cleanText: true,
  generateSummary: true,
  detectLanguage: true,
};

/**
 * Process uploaded file and extract document information
 */
export async function processUploadedFile(
  fileBuffer: Buffer,
  filename: string,
  mimeType: string,
  additionalMetadata: Partial<DocumentMetadata> = {}
): Promise<Document> {
  try {
    console.log(`Processing file: ${filename} (${mimeType})`);
    
    // Extract text content from file
    const rawText = await extractTextFromFile(fileBuffer, mimeType, filename);
    
    if (!rawText || rawText.trim().length === 0) {
      throw new Error('No text content could be extracted from the file');
    }
    
    // Clean and process text
    const processedText = cleanText(rawText, {
      removeExtraWhitespace: true,
      removeSpecialChars: false,
      preserveFormatting: true,
    });
    
    // Generate metadata
    const textStats = getTextStatistics(processedText);
    const detectedLanguage = detectLanguage(processedText);
    const summary = generateTextSummary(processedText, 200);
    
    const metadata: DocumentMetadata = {
      size: fileBuffer.length,
      type: mimeType,
      language: detectedLanguage,
      summary,
      ...textStats,
      ...additionalMetadata,
    };
    
    // Generate document ID
    const documentId = uuidv4();
    
    const document: Document = {
      id: documentId,
      filename,
      content: processedText,
      metadata,
      chunks: [], // Will be populated during chunk processing
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    
    console.log(`Successfully processed document: ${filename}`);
    console.log(`- Content length: ${processedText.length} characters`);
    console.log(`- Language: ${detectedLanguage}`);
    console.log(`- Word count: ${textStats.wordCount}`);
    
    return document;
  } catch (error) {
    console.error('Document processing error:', error);
    throw new Error(`Failed to process document ${filename}: ${error}`);
  }
}

/**
 * Chunk document text and generate embeddings
 */
export async function processDocumentChunks(
  document: Document,
  options: Partial<DocumentProcessingOptions> = {}
): Promise<ProcessDocumentResponse> {
  try {
    const config = { ...DEFAULT_PROCESSING_OPTIONS, ...options };
    
    console.log(`Processing chunks for document: ${document.filename}`);
    
    // Generate text chunks
    const chunks = chunkText(document.content, document.id, {
      chunkSize: config.chunkSize,
      overlap: config.chunkOverlap,
      strategy: 'sentence', // Use sentence-based chunking for better semantic coherence
    });
    
    if (chunks.length === 0) {
      throw new Error('No chunks were generated from the document');
    }
    
    console.log(`Generated ${chunks.length} chunks`);
    
    // Generate embeddings for chunks
    const chunksWithEmbeddings = await generateChunkEmbeddings(chunks, {
      provider: config.embeddingProvider,
      model: config.embeddingModel,
      batchSize: 50, // Smaller batch size for better error handling
    });
    
    console.log(`Generated embeddings for ${chunksWithEmbeddings.length} chunks`);
    
    // Store chunks in vector database
    await storeChunks(chunksWithEmbeddings, config.indexName);
    
    console.log(`Stored chunks in Pinecone index: ${config.indexName}`);
    
    // Update document with chunks
    document.chunks = chunks;
    document.updatedAt = new Date();
    
    return {
      success: true,
      chunksCreated: chunks.length,
      embeddingsGenerated: chunksWithEmbeddings.length,
      message: `Successfully processed ${chunks.length} chunks with embeddings`,
    };
  } catch (error) {
    console.error('Chunk processing error:', error);
    return {
      success: false,
      chunksCreated: 0,
      embeddingsGenerated: 0,
      message: 'Failed to process document chunks',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Complete document processing pipeline
 */
export async function processDocument(
  fileBuffer: Buffer,
  filename: string,
  mimeType: string,
  processingOptions: Partial<DocumentProcessingOptions> = {},
  documentMetadata: Partial<DocumentMetadata> = {}
): Promise<{
  document: Document;
  processing: ProcessDocumentResponse;
}> {
  try {
    // Step 1: Process uploaded file
    const document = await processUploadedFile(
      fileBuffer,
      filename,
      mimeType,
      documentMetadata
    );
    
    // Step 2: Process chunks and embeddings
    const processing = await processDocumentChunks(document, processingOptions);
    
    return {
      document,
      processing,
    };
  } catch (error) {
    console.error('Complete document processing error:', error);
    throw new Error(`Failed to process document: ${error}`);
  }
}

/**
 * Validate file before processing
 */
export function validateFile(
  fileBuffer: Buffer,
  filename: string,
  mimeType: string,
  maxSizeBytes: number = 10 * 1024 * 1024 // 10MB default
): { isValid: boolean; error?: string } {
  // Check file size
  if (fileBuffer.length > maxSizeBytes) {
    return {
      isValid: false,
      error: `File size (${Math.round(fileBuffer.length / 1024 / 1024)}MB) exceeds maximum allowed size (${Math.round(maxSizeBytes / 1024 / 1024)}MB)`,
    };
  }
  
  // Check supported file types
  const supportedTypes = [
    'application/pdf',
    'text/plain',
    'text/markdown',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ];
  
  if (!supportedTypes.includes(mimeType)) {
    return {
      isValid: false,
      error: `File type ${mimeType} is not supported. Supported types: ${supportedTypes.join(', ')}`,
    };
  }
  
  // Check filename
  if (!filename || filename.trim().length === 0) {
    return {
      isValid: false,
      error: 'Filename is required',
    };
  }
  
  // Check for potentially malicious files
  const dangerousExtensions = ['.exe', '.bat', '.cmd', '.com', '.scr', '.js', '.vbs'];
  const fileExtension = filename.toLowerCase().substring(filename.lastIndexOf('.'));
  
  if (dangerousExtensions.includes(fileExtension)) {
    return {
      isValid: false,
      error: `File extension ${fileExtension} is not allowed for security reasons`,
    };
  }
  
  return { isValid: true };
}

/**
 * Get processing status for a document
 */
export interface ProcessingStatus {
  documentId: string;
  filename: string;
  status: 'uploaded' | 'processing' | 'completed' | 'error';
  progress: number; // 0-100
  chunksTotal?: number;
  chunksProcessed?: number;
  embeddingsGenerated?: number;
  error?: string;
  startedAt?: Date;
  completedAt?: Date;
}

// In-memory storage for processing status (in production, use Redis or database)
const processingStatusMap = new Map<string, ProcessingStatus>();

/**
 * Update processing status
 */
export function updateProcessingStatus(
  documentId: string,
  updates: Partial<ProcessingStatus>
): void {
  const current = processingStatusMap.get(documentId) || {
    documentId,
    filename: 'Unknown',
    status: 'uploaded',
    progress: 0,
  };
  
  const updated = { ...current, ...updates };
  processingStatusMap.set(documentId, updated);
}

/**
 * Get processing status
 */
export function getProcessingStatus(documentId: string): ProcessingStatus | null {
  return processingStatusMap.get(documentId) || null;
}

/**
 * Clean up old processing status entries
 */
export function cleanupProcessingStatus(olderThanHours: number = 24): void {
  const cutoffTime = new Date(Date.now() - olderThanHours * 60 * 60 * 1000);
  
  for (const [documentId, status] of processingStatusMap.entries()) {
    if (status.completedAt && status.completedAt < cutoffTime) {
      processingStatusMap.delete(documentId);
    }
  }
}

/**
 * Process multiple documents in batch
 */
export async function processBatchDocuments(
  files: Array<{
    buffer: Buffer;
    filename: string;
    mimeType: string;
    metadata?: Partial<DocumentMetadata>;
  }>,
  options: Partial<DocumentProcessingOptions> = {}
): Promise<Array<{
  filename: string;
  success: boolean;
  document?: Document;
  processing?: ProcessDocumentResponse;
  error?: string;
}>> {
  const results: Array<{
    filename: string;
    success: boolean;
    document?: Document;
    processing?: ProcessDocumentResponse;
    error?: string;
  }> = [];
  
  console.log(`Processing batch of ${files.length} documents`);
  
  for (const file of files) {
    try {
      const result = await processDocument(
        file.buffer,
        file.filename,
        file.mimeType,
        options,
        file.metadata
      );
      
      results.push({
        filename: file.filename,
        success: true,
        document: result.document,
        processing: result.processing,
      });
    } catch (error) {
      console.error(`Failed to process ${file.filename}:`, error);
      results.push({
        filename: file.filename,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
  
  const successful = results.filter(r => r.success).length;
  console.log(`Batch processing completed: ${successful}/${files.length} successful`);
  
  return results;
}

/**
 * Reprocess document with new settings
 */
export async function reprocessDocument(
  document: Document,
  newOptions: Partial<DocumentProcessingOptions> = {}
): Promise<ProcessDocumentResponse> {
  try {
    console.log(`Reprocessing document: ${document.filename}`);
    
    // Delete existing chunks from vector database
    const config = { ...DEFAULT_PROCESSING_OPTIONS, ...newOptions };
    
    // Note: In production, you'd want to implement chunk deletion
    console.warn('Document reprocessing: existing chunks should be deleted from vector database');
    
    // Process with new options
    const result = await processDocumentChunks(document, newOptions);
    
    console.log(`Reprocessing completed for: ${document.filename}`);
    return result;
  } catch (error) {
    console.error('Document reprocessing error:', error);
    throw new Error(`Failed to reprocess document: ${error}`);
  }
}