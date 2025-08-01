import { DocumentChunk, EmbeddingRequest, EmbeddingResponse } from '@/types';
import { generateEmbedding, generateBatchEmbeddings } from './openai';
import { generateCohereEmbeddings } from './cohere';

/**
 * Unified embeddings service that supports multiple providers
 */

export type EmbeddingProvider = 'openai' | 'cohere';

export interface EmbeddingConfig {
  provider: EmbeddingProvider;
  model: string;
  batchSize: number;
  maxRetries: number;
  retryDelay: number;
}

export const DEFAULT_EMBEDDING_CONFIG: EmbeddingConfig = {
  provider: 'openai',
  model: 'text-embedding-3-small',
  batchSize: 100,
  maxRetries: 3,
  retryDelay: 1000,
};

/**
 * Generate embedding for a single text
 */
export async function generateSingleEmbedding(
  text: string,
  config: Partial<EmbeddingConfig> = {}
): Promise<EmbeddingResponse> {
  const finalConfig = { ...DEFAULT_EMBEDDING_CONFIG, ...config };
  
  try {
    switch (finalConfig.provider) {
      case 'openai':
        return await generateEmbedding({ text, model: finalConfig.model });
      
      case 'cohere':
        const embeddings = await generateCohereEmbeddings([text], finalConfig.model);
        return {
          embedding: embeddings[0],
          tokenCount: Math.ceil(text.length / 4), // Rough estimation
        };
      
      default:
        throw new Error(`Unsupported embedding provider: ${finalConfig.provider}`);
    }
  } catch (error) {
    console.error('Single embedding generation error:', error);
    throw new Error(`Failed to generate embedding: ${error}`);
  }
}

/**
 * Generate embeddings for multiple texts
 */
export async function generateMultipleEmbeddings(
  texts: string[],
  config: Partial<EmbeddingConfig> = {}
): Promise<EmbeddingResponse[]> {
  const finalConfig = { ...DEFAULT_EMBEDDING_CONFIG, ...config };
  
  if (texts.length === 0) {
    return [];
  }
  
  try {
    switch (finalConfig.provider) {
      case 'openai':
        return await generateBatchEmbeddings(texts, finalConfig.model);
      
      case 'cohere':
        const embeddings = await generateCohereEmbeddings(texts, finalConfig.model);
        return embeddings.map((embedding, index) => ({
          embedding,
          tokenCount: Math.ceil(texts[index].length / 4),
        }));
      
      default:
        throw new Error(`Unsupported embedding provider: ${finalConfig.provider}`);
    }
  } catch (error) {
    console.error('Multiple embeddings generation error:', error);
    throw new Error(`Failed to generate embeddings: ${error}`);
  }
}

/**
 * Generate embeddings for document chunks with retry logic
 */
export async function generateChunkEmbeddings(
  chunks: DocumentChunk[],
  config: Partial<EmbeddingConfig> = {}
): Promise<Array<DocumentChunk & { embedding: number[] }>> {
  const finalConfig = { ...DEFAULT_EMBEDDING_CONFIG, ...config };
  const { batchSize, maxRetries, retryDelay } = finalConfig;
  
  const results: Array<DocumentChunk & { embedding: number[] }> = [];
  
  // Process chunks in batches
  for (let i = 0; i < chunks.length; i += batchSize) {
    const batch = chunks.slice(i, i + batchSize);
    const batchTexts = batch.map(chunk => chunk.content);
    
    let attempts = 0;
    let batchResults: EmbeddingResponse[] | null = null;
    
    // Retry logic
    while (attempts < maxRetries && !batchResults) {
      try {
        batchResults = await generateMultipleEmbeddings(batchTexts, config);
      } catch (error) {
        attempts++;
        console.error(`Batch embedding attempt ${attempts} failed:`, error);
        
        if (attempts < maxRetries) {
          console.log(`Retrying in ${retryDelay}ms...`);
          await new Promise(resolve => setTimeout(resolve, retryDelay));
        } else {
          throw new Error(`Failed to generate embeddings after ${maxRetries} attempts: ${error}`);
        }
      }
    }
    
    if (!batchResults) {
      throw new Error('Failed to generate batch embeddings');
    }
    
    // Combine chunks with their embeddings
    const batchWithEmbeddings = batch.map((chunk, index) => ({
      ...chunk,
      embedding: batchResults![index].embedding,
    }));
    
    results.push(...batchWithEmbeddings);
    
    console.log(`Generated embeddings for batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(chunks.length / batchSize)}`);
  }
  
  return results;
}

/**
 * Generate query embedding (optimized for search)
 */
export async function generateQueryEmbedding(
  query: string,
  config: Partial<EmbeddingConfig> = {}
): Promise<number[]> {
  const finalConfig = { ...DEFAULT_EMBEDDING_CONFIG, ...config };
  
  try {
    switch (finalConfig.provider) {
      case 'openai':
        const result = await generateEmbedding({ text: query, model: finalConfig.model });
        return result.embedding;
      
      case 'cohere':
        const embeddings = await generateCohereEmbeddings(
          [query], 
          finalConfig.model, 
          'search_query' // Optimize for query use case
        );
        return embeddings[0];
      
      default:
        throw new Error(`Unsupported embedding provider: ${finalConfig.provider}`);
    }
  } catch (error) {
    console.error('Query embedding generation error:', error);
    throw new Error(`Failed to generate query embedding: ${error}`);
  }
}

/**
 * Calculate cosine similarity between two embeddings
 */
export function calculateCosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) {
    throw new Error('Embedding dimensions must match');
  }
  
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  
  if (normA === 0 || normB === 0) {
    return 0;
  }
  
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Find most similar embeddings using cosine similarity
 */
export function findSimilarEmbeddings(
  queryEmbedding: number[],
  candidateEmbeddings: Array<{ id: string; embedding: number[]; metadata?: any }>,
  topK: number = 10,
  threshold: number = 0.7
): Array<{ id: string; score: number; metadata?: any }> {
  const similarities = candidateEmbeddings.map(candidate => ({
    id: candidate.id,
    score: calculateCosineSimilarity(queryEmbedding, candidate.embedding),
    metadata: candidate.metadata,
  }));
  
  return similarities
    .filter(item => item.score >= threshold)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

/**
 * Validate embedding dimensions
 */
export function validateEmbedding(
  embedding: number[],
  expectedDimension: number
): boolean {
  if (!Array.isArray(embedding)) {
    return false;
  }
  
  if (embedding.length !== expectedDimension) {
    return false;
  }
  
  // Check for valid numbers
  return embedding.every(value => 
    typeof value === 'number' && 
    !isNaN(value) && 
    isFinite(value)
  );
}

/**
 * Normalize embedding vector
 */
export function normalizeEmbedding(embedding: number[]): number[] {
  const norm = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0));
  
  if (norm === 0) {
    return embedding;
  }
  
  return embedding.map(val => val / norm);
}

/**
 * Reduce embedding dimensions using PCA (simplified version)
 */
export function reduceEmbeddingDimensions(
  embeddings: number[][],
  targetDimension: number
): number[][] {
  if (embeddings.length === 0 || targetDimension >= embeddings[0].length) {
    return embeddings;
  }
  
  // This is a simplified PCA implementation
  // For production use, consider using a proper ML library
  console.warn('Using simplified PCA implementation. Consider using a proper ML library for production.');
  
  // For now, just return the first N dimensions
  return embeddings.map(embedding => embedding.slice(0, targetDimension));
}

/**
 * Cluster embeddings using k-means (simplified version)
 */
export function clusterEmbeddings(
  embeddings: Array<{ id: string; embedding: number[]; metadata?: any }>,
  k: number = 5,
  maxIterations: number = 100
): Array<{
  cluster: number;
  centroid: number[];
  members: Array<{ id: string; metadata?: any }>;
}> {
  if (embeddings.length === 0 || k <= 0) {
    return [];
  }
  
  const dimension = embeddings[0].embedding.length;
  
  // Initialize centroids randomly
  let centroids = Array.from({ length: k }, () =>
    Array.from({ length: dimension }, () => Math.random() - 0.5)
  );
  
  let assignments = new Array(embeddings.length).fill(0);
  
  for (let iter = 0; iter < maxIterations; iter++) {
    let changed = false;
    
    // Assign points to nearest centroid
    embeddings.forEach((point, i) => {
      let minDistance = Infinity;
      let nearestCluster = 0;
      
      centroids.forEach((centroid, j) => {
        const distance = 1 - calculateCosineSimilarity(point.embedding, centroid);
        if (distance < minDistance) {
          minDistance = distance;
          nearestCluster = j;
        }
      });
      
      if (assignments[i] !== nearestCluster) {
        assignments[i] = nearestCluster;
        changed = true;
      }
    });
    
    if (!changed) break;
    
    // Update centroids
    centroids = centroids.map((_, j) => {
      const clusterPoints = embeddings.filter((_, i) => assignments[i] === j);
      if (clusterPoints.length === 0) return centroids[j];
      
      const newCentroid = new Array(dimension).fill(0);
      clusterPoints.forEach(point => {
        point.embedding.forEach((val, dim) => {
          newCentroid[dim] += val / clusterPoints.length;
        });
      });
      
      return newCentroid;
    });
  }
  
  // Format results
  return centroids.map((centroid, i) => ({
    cluster: i,
    centroid,
    members: embeddings
      .filter((_, j) => assignments[j] === i)
      .map(point => ({ id: point.id, metadata: point.metadata })),
  }));
}

/**
 * Get embedding statistics
 */
export function getEmbeddingStatistics(embeddings: number[][]): {
  dimension: number;
  count: number;
  meanNorm: number;
  stdNorm: number;
  minValue: number;
  maxValue: number;
} {
  if (embeddings.length === 0) {
    return {
      dimension: 0,
      count: 0,
      meanNorm: 0,
      stdNorm: 0,
      minValue: 0,
      maxValue: 0,
    };
  }
  
  const dimension = embeddings[0].length;
  const norms = embeddings.map(emb => Math.sqrt(emb.reduce((sum, val) => sum + val * val, 0)));
  const allValues = embeddings.flat();
  
  const meanNorm = norms.reduce((sum, norm) => sum + norm, 0) / norms.length;
  const stdNorm = Math.sqrt(
    norms.reduce((sum, norm) => sum + Math.pow(norm - meanNorm, 2), 0) / norms.length
  );
  
  return {
    dimension,
    count: embeddings.length,
    meanNorm,
    stdNorm,
    minValue: Math.min(...allValues),
    maxValue: Math.max(...allValues),
  };
}