import { DocumentChunk, ChunkMetadata } from '@/types';
import { v4 as uuidv4 } from 'uuid';

/**
 * Text chunking utilities for RAG pipeline
 * Implements various strategies for splitting documents into manageable chunks
 */

export interface ChunkingOptions {
  chunkSize: number;
  overlap: number;
  strategy: 'fixed' | 'sentence' | 'paragraph' | 'semantic';
  minChunkSize?: number;
  maxChunkSize?: number;
  separators?: string[];
}

export const DEFAULT_CHUNKING_OPTIONS: ChunkingOptions = {
  chunkSize: 1000,
  overlap: 200,
  strategy: 'sentence',
  minChunkSize: 100,
  maxChunkSize: 2000,
  separators: ['\n\n', '\n', '. ', '! ', '? ', '; ', ', ']
};

/**
 * Splits text into chunks using fixed character count
 */
export function fixedSizeChunking(
  text: string,
  options: ChunkingOptions
): string[] {
  const { chunkSize, overlap } = options;
  const chunks: string[] = [];
  
  for (let i = 0; i < text.length; i += chunkSize - overlap) {
    const chunk = text.slice(i, i + chunkSize);
    if (chunk.trim().length > 0) {
      chunks.push(chunk.trim());
    }
  }
  
  return chunks;
}

/**
 * Splits text into chunks at sentence boundaries
 */
export function sentenceChunking(
  text: string,
  options: ChunkingOptions
): string[] {
  const { chunkSize, overlap, minChunkSize = 100 } = options;
  const sentences = splitIntoSentences(text);
  const chunks: string[] = [];
  
  let currentChunk = '';
  let overlapText = '';
  
  for (const sentence of sentences) {
    const potentialChunk = overlapText + currentChunk + sentence;
    
    if (potentialChunk.length <= chunkSize) {
      currentChunk += sentence;
    } else {
      // Finalize current chunk if it meets minimum size
      if (currentChunk.trim().length >= minChunkSize) {
        chunks.push((overlapText + currentChunk).trim());
        
        // Calculate overlap for next chunk
        const words = currentChunk.trim().split(/\s+/);
        const overlapWords = Math.floor(words.length * (overlap / chunkSize));
        overlapText = words.slice(-overlapWords).join(' ') + ' ';
      }
      
      currentChunk = sentence;
    }
  }
  
  // Add final chunk
  if (currentChunk.trim().length >= minChunkSize) {
    chunks.push((overlapText + currentChunk).trim());
  }
  
  return chunks.filter(chunk => chunk.length > 0);
}

/**
 * Splits text into chunks at paragraph boundaries
 */
export function paragraphChunking(
  text: string,
  options: ChunkingOptions
): string[] {
  const { chunkSize, overlap, minChunkSize = 100 } = options;
  const paragraphs = text.split(/\n\s*\n/).filter(p => p.trim().length > 0);
  const chunks: string[] = [];
  
  let currentChunk = '';
  let overlapText = '';
  
  for (const paragraph of paragraphs) {
    const potentialChunk = overlapText + currentChunk + '\n\n' + paragraph;
    
    if (potentialChunk.length <= chunkSize) {
      currentChunk += (currentChunk ? '\n\n' : '') + paragraph;
    } else {
      // Finalize current chunk
      if (currentChunk.trim().length >= minChunkSize) {
        chunks.push((overlapText + currentChunk).trim());
        
        // Calculate overlap
        const sentences = splitIntoSentences(currentChunk);
        const overlapSentenceCount = Math.max(1, Math.floor(sentences.length * 0.2));
        overlapText = sentences.slice(-overlapSentenceCount).join(' ') + ' ';
      }
      
      currentChunk = paragraph;
    }
  }
  
  // Add final chunk
  if (currentChunk.trim().length >= minChunkSize) {
    chunks.push((overlapText + currentChunk).trim());
  }
  
  return chunks.filter(chunk => chunk.length > 0);
}

/**
 * Splits text into chunks using recursive character splitting
 */
export function recursiveChunking(
  text: string,
  options: ChunkingOptions
): string[] {
  const { chunkSize, overlap, separators = DEFAULT_CHUNKING_OPTIONS.separators! } = options;
  
  if (text.length <= chunkSize) {
    return [text];
  }
  
  // Try each separator in order
  for (const separator of separators) {
    if (text.includes(separator)) {
      const parts = text.split(separator);
      const chunks: string[] = [];
      let currentChunk = '';
      
      for (const part of parts) {
        const potentialChunk = currentChunk + (currentChunk ? separator : '') + part;
        
        if (potentialChunk.length <= chunkSize) {
          currentChunk = potentialChunk;
        } else {
          if (currentChunk) {
            chunks.push(currentChunk);
            
            // Add overlap
            const overlapSize = Math.min(overlap, currentChunk.length);
            currentChunk = currentChunk.slice(-overlapSize) + separator + part;
          } else {
            // Part is too long, recursively split it
            chunks.push(...recursiveChunking(part, options));
          }
        }
      }
      
      if (currentChunk) {
        chunks.push(currentChunk);
      }
      
      return chunks.filter(chunk => chunk.trim().length > 0);
    }
  }
  
  // Fallback to fixed size chunking
  return fixedSizeChunking(text, options);
}

/**
 * Main chunking function that delegates to appropriate strategy
 */
export function chunkText(
  text: string,
  documentId: string,
  options: Partial<ChunkingOptions> = {}
): DocumentChunk[] {
  const config = { ...DEFAULT_CHUNKING_OPTIONS, ...options };
  
  let textChunks: string[];
  
  switch (config.strategy) {
    case 'fixed':
      textChunks = fixedSizeChunking(text, config);
      break;
    case 'sentence':
      textChunks = sentenceChunking(text, config);
      break;
    case 'paragraph':
      textChunks = paragraphChunking(text, config);
      break;
    case 'semantic':
      // For now, fall back to sentence chunking
      // In a real implementation, you might use embeddings for semantic chunking
      textChunks = sentenceChunking(text, config);
      break;
    default:
      textChunks = recursiveChunking(text, config);
  }
  
  // Convert text chunks to DocumentChunk objects
  return textChunks.map((content, index) => {
    const startIndex = text.indexOf(content);
    const endIndex = startIndex + content.length;
    
    const metadata: ChunkMetadata = {
      startIndex,
      endIndex,
      wordCount: content.split(/\s+/).length,
      tokenCount: estimateTokenCount(content),
      index
    };
    
    return {
      id: uuidv4(),
      documentId,
      content: content.trim(),
      metadata,
      index
    };
  });
}

/**
 * Splits text into sentences using regex
 */
function splitIntoSentences(text: string): string[] {
  // Simple sentence splitting - in production, consider using more sophisticated NLP
  return text
    .split(/(?<=[.!?])\s+/)
    .filter(sentence => sentence.trim().length > 0)
    .map(sentence => sentence.trim() + ' ');
}

/**
 * Estimates token count for a text string
 * Uses a rough approximation: 1 token ≈ 4 characters for English text
 */
export function estimateTokenCount(text: string): number {
  // More accurate estimation would use tiktoken or similar
  return Math.ceil(text.length / 4);
}

/**
 * Validates chunk size and overlap parameters
 */
export function validateChunkingOptions(options: ChunkingOptions): boolean {
  const { chunkSize, overlap, minChunkSize = 0, maxChunkSize = Infinity } = options;
  
  if (chunkSize <= 0) return false;
  if (overlap < 0 || overlap >= chunkSize) return false;
  if (minChunkSize < 0 || minChunkSize > chunkSize) return false;
  if (maxChunkSize < chunkSize) return false;
  
  return true;
}

/**
 * Optimizes chunk boundaries to avoid splitting mid-sentence or mid-word
 */
export function optimizeChunkBoundaries(chunks: string[]): string[] {
  return chunks.map(chunk => {
    // Ensure chunk doesn't start or end mid-word
    let optimized = chunk.trim();
    
    // If chunk starts with lowercase letter, it might be mid-sentence
    if (optimized.match(/^[a-z]/)) {
      const firstSpace = optimized.indexOf(' ');
      if (firstSpace > 0) {
        optimized = optimized.substring(firstSpace + 1);
      }
    }
    
    // If chunk doesn't end with punctuation, try to complete the sentence
    if (!optimized.match(/[.!?]$/)) {
      const lastPunctuation = Math.max(
        optimized.lastIndexOf('.'),
        optimized.lastIndexOf('!'),
        optimized.lastIndexOf('?')
      );
      
      if (lastPunctuation > optimized.length * 0.8) {
        optimized = optimized.substring(0, lastPunctuation + 1);
      }
    }
    
    return optimized;
  }).filter(chunk => chunk.length > 50); // Filter out too-short chunks
}