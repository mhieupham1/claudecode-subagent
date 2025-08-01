import { Pinecone } from '@pinecone-database/pinecone';
import { DocumentChunk, SearchQuery, SearchResult } from '@/types';

/**
 * Pinecone vector database integration for storing and searching embeddings
 */

let pineconeClient: Pinecone | null = null;

export function getPineconeClient(): Pinecone {
  if (!pineconeClient) {
    if (!process.env.PINECONE_API_KEY) {
      throw new Error('PINECONE_API_KEY environment variable is required');
    }
    
    pineconeClient = new Pinecone({
      apiKey: process.env.PINECONE_API_KEY,
    });
  }
  
  return pineconeClient;
}

/**
 * Get or create a Pinecone index
 */
export async function getOrCreateIndex(
  indexName: string,
  dimension: number = 1536,
  metric: 'cosine' | 'euclidean' | 'dotproduct' = 'cosine'
) {
  try {
    const client = getPineconeClient();
    
    // Check if index exists
    const indexList = await client.listIndexes();
    const existingIndex = indexList.indexes?.find(index => index.name === indexName);
    
    if (!existingIndex) {
      console.log(`Creating Pinecone index: ${indexName}`);
      
      await client.createIndex({
        name: indexName,
        dimension,
        metric,
        spec: {
          serverless: {
            cloud: 'aws',
            region: 'us-east-1'
          }
        }
      });
      
      // Wait for index to be ready
      let isReady = false;
      while (!isReady) {
        const indexDescription = await client.describeIndex(indexName);
        isReady = indexDescription.status?.ready === true;
        
        if (!isReady) {
          console.log('Waiting for index to be ready...');
          await new Promise(resolve => setTimeout(resolve, 5000));
        }
      }
      
      console.log(`Index ${indexName} created and ready`);
    }
    
    return client.index(indexName);
  } catch (error) {
    console.error('Pinecone index error:', error);
    throw new Error(`Failed to get or create index: ${error}`);
  }
}

/**
 * Store document chunks with embeddings in Pinecone
 */
export async function storeChunks(
  chunks: Array<DocumentChunk & { embedding: number[] }>,
  indexName: string
): Promise<void> {
  try {
    const index = await getOrCreateIndex(indexName);
    
    // Prepare vectors for upsert
    const vectors = chunks.map(chunk => ({
      id: chunk.id,
      values: chunk.embedding,
      metadata: {
        documentId: chunk.documentId,
        content: chunk.content,
        startIndex: chunk.metadata.startIndex,
        endIndex: chunk.metadata.endIndex,
        wordCount: chunk.metadata.wordCount,
        tokenCount: chunk.metadata.tokenCount,
        chunkIndex: chunk.index,
        pageNumber: chunk.metadata.pageNumber,
        section: chunk.metadata.section,
      }
    }));
    
    // Pinecone has limits on batch size, so we need to chunk the requests
    const batchSize = 100;
    
    for (let i = 0; i < vectors.length; i += batchSize) {
      const batch = vectors.slice(i, i + batchSize);
      
      await index.upsert(batch);
      console.log(`Stored ${batch.length} chunks (batch ${Math.floor(i / batchSize) + 1})`);
    }
    
    console.log(`Successfully stored ${vectors.length} chunks in Pinecone`);
  } catch (error) {
    console.error('Pinecone store error:', error);
    throw new Error(`Failed to store chunks: ${error}`);
  }
}

/**
 * Search for similar chunks using vector similarity
 */
export async function searchSimilarChunks(
  query: SearchQuery,
  queryEmbedding: number[],
  indexName: string
): Promise<SearchResult[]> {
  try {
    const index = await getOrCreateIndex(indexName);
    
    const searchRequest: any = {
      vector: queryEmbedding,
      topK: query.topK || 10,
      includeMetadata: true,
      includeValues: false,
    };
    
    // Add filter if provided
    if (query.filter) {
      searchRequest.filter = query.filter;
    }
    
    const searchResponse = await index.query(searchRequest);
    
    if (!searchResponse.matches) {
      return [];
    }
    
    // Transform Pinecone results to SearchResult format
    const results: SearchResult[] = searchResponse.matches
      .filter(match => {
        const score = match.score || 0;
        const threshold = query.threshold || 0.7;
        return score >= threshold;
      })
      .map(match => ({
        id: match.id || '',
        content: match.metadata?.content as string || '',
        score: match.score || 0,
        documentId: match.metadata?.documentId as string || '',
        metadata: {
          startIndex: match.metadata?.startIndex as number || 0,
          endIndex: match.metadata?.endIndex as number || 0,
          wordCount: match.metadata?.wordCount as number || 0,
          tokenCount: match.metadata?.tokenCount as number || 0,
          index: match.metadata?.chunkIndex as number || 0,
          pageNumber: match.metadata?.pageNumber as number,
          section: match.metadata?.section as string,
        }
      }));
    
    return results.sort((a, b) => b.score - a.score);
  } catch (error) {
    console.error('Pinecone search error:', error);
    throw new Error(`Failed to search chunks: ${error}`);
  }
}

/**
 * Delete chunks for a specific document
 */
export async function deleteDocumentChunks(
  documentId: string,
  indexName: string
): Promise<void> {
  try {
    const index = await getOrCreateIndex(indexName);
    
    await index.deleteMany({
      filter: { documentId: { $eq: documentId } }
    });
    
    console.log(`Deleted chunks for document: ${documentId}`);
  } catch (error) {
    console.error('Pinecone delete error:', error);
    throw new Error(`Failed to delete document chunks: ${error}`);
  }
}

/**
 * Get statistics about the index
 */
export async function getIndexStats(indexName: string): Promise<{
  totalVectors: number;
  indexFullness: number;
  dimension: number;
}> {
  try {
    const index = await getOrCreateIndex(indexName);
    const stats = await index.describeIndexStats();
    
    return {
      totalVectors: stats.totalVectorCount || 0,
      indexFullness: stats.indexFullness || 0,
      dimension: stats.dimension || 0,
    };
  } catch (error) {
    console.error('Pinecone stats error:', error);
    throw new Error(`Failed to get index stats: ${error}`);
  }
}

/**
 * List all vectors with a specific document ID
 */
export async function listDocumentVectors(
  documentId: string,
  indexName: string
): Promise<string[]> {
  try {
    const index = await getOrCreateIndex(indexName);
    
    // Use query with filter to find all vectors for the document
    const searchResponse = await index.query({
      vector: new Array(1536).fill(0), // Dummy vector
      topK: 1000, // Maximum results
      filter: { documentId: { $eq: documentId } },
      includeMetadata: false,
      includeValues: false,
    });
    
    return searchResponse.matches?.map(match => match.id || '') || [];
  } catch (error) {
    console.error('Pinecone list vectors error:', error);
    throw new Error(`Failed to list document vectors: ${error}`);
  }
}

/**
 * Update chunk metadata
 */
export async function updateChunkMetadata(
  chunkId: string,
  metadata: Record<string, any>,
  indexName: string
): Promise<void> {
  try {
    const index = await getOrCreateIndex(indexName);
    
    // Fetch current vector to preserve the values
    const fetchResponse = await index.fetch([chunkId]);
    const vector = fetchResponse.vectors?.[chunkId];
    
    if (!vector) {
      throw new Error(`Vector with ID ${chunkId} not found`);
    }
    
    // Update with new metadata
    await index.upsert([{
      id: chunkId,
      values: vector.values || [],
      metadata: { ...vector.metadata, ...metadata }
    }]);
    
    console.log(`Updated metadata for chunk: ${chunkId}`);
  } catch (error) {
    console.error('Pinecone update metadata error:', error);
    throw new Error(`Failed to update chunk metadata: ${error}`);
  }
}

/**
 * Validate Pinecone configuration
 */
export async function validatePineconeConfig(): Promise<boolean> {
  try {
    const client = getPineconeClient();
    await client.listIndexes();
    return true;
  } catch (error) {
    console.error('Pinecone validation failed:', error);
    return false;
  }
}

/**
 * Create a backup of index data (for small indices)
 */
export async function backupIndex(
  indexName: string,
  batchSize: number = 100
): Promise<Array<{ id: string; values: number[]; metadata: any }>> {
  try {
    const index = await getOrCreateIndex(indexName);
    const backup: Array<{ id: string; values: number[]; metadata: any }> = [];
    
    // This is a simplified backup approach
    // For production, you'd need a more robust solution
    console.warn('Index backup is not fully implemented. This is a placeholder.');
    
    return backup;
  } catch (error) {
    console.error('Pinecone backup error:', error);
    throw new Error(`Failed to backup index: ${error}`);
  }
}

/**
 * Delete an entire index
 */
export async function deleteIndex(indexName: string): Promise<void> {
  try {
    const client = getPineconeClient();
    await client.deleteIndex(indexName);
    console.log(`Deleted index: ${indexName}`);
  } catch (error) {
    console.error('Pinecone delete index error:', error);
    throw new Error(`Failed to delete index: ${error}`);
  }
}