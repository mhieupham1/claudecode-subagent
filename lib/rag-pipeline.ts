import { SearchQuery, SearchResult, RAGResponse, QueryRequest, QueryResponse } from '@/types';
import { generateQueryEmbedding } from './embeddings';
import { searchSimilarChunks } from './pinecone';
import { generateRAGResponse } from './openai';
import { rerankResults } from './cohere';

/**
 * Complete RAG (Retrieval-Augmented Generation) pipeline
 */

export interface RAGConfig {
  indexName: string;
  embeddingProvider: 'openai' | 'cohere';
  embeddingModel: string;
  chatModel: string;
  maxTokens: number;
  temperature: number;
  topK: number;
  similarityThreshold: number;
  useReranking: boolean;
  rerankingModel: string;
  maxContextLength: number;
}

export const DEFAULT_RAG_CONFIG: RAGConfig = {
  indexName: 'rag-documents',
  embeddingProvider: 'openai',
  embeddingModel: 'text-embedding-3-small',
  chatModel: 'gpt-3.5-turbo',
  maxTokens: 1000,
  temperature: 0.1,
  topK: 10,
  similarityThreshold: 0.7,
  useReranking: true,
  rerankingModel: 'rerank-english-v2.0',
  maxContextLength: 4000,
};

/**
 * Execute complete RAG query pipeline
 */
export async function executeRAGQuery(
  request: QueryRequest,
  config: Partial<RAGConfig> = {}
): Promise<QueryResponse> {
  try {
    const finalConfig = { ...DEFAULT_RAG_CONFIG, ...config };
    
    console.log(`Executing RAG query: "${request.query}"`);
    
    // Step 1: Generate query embedding
    console.log('Step 1: Generating query embedding...');
    const queryEmbedding = await generateQueryEmbedding(request.query, {
      provider: finalConfig.embeddingProvider,
      model: finalConfig.embeddingModel,
    });
    
    // Step 2: Search similar chunks
    console.log('Step 2: Searching for similar chunks...');
    const searchQuery: SearchQuery = {
      query: request.query,
      topK: request.topK || finalConfig.topK,
      threshold: finalConfig.similarityThreshold,
    };
    
    let searchResults = await searchSimilarChunks(
      searchQuery,
      queryEmbedding,
      finalConfig.indexName
    );
    
    if (searchResults.length === 0) {
      return {
        success: true,
        message: 'No relevant documents found for your query',
        data: {
          answer: "I couldn't find any relevant information in the knowledge base to answer your question. Please try rephrasing your query or check if the relevant documents have been uploaded.",
          sources: [],
          confidence: 0,
          model: finalConfig.chatModel,
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
        },
      };
    }
    
    console.log(`Found ${searchResults.length} relevant chunks`);
    
    // Step 3: Rerank results (optional)
    if (finalConfig.useReranking && searchResults.length > 1) {
      console.log('Step 3: Reranking results...');
      try {
        searchResults = await rerankResults(
          request.query,
          searchResults,
          Math.min(searchResults.length, finalConfig.topK),
          finalConfig.rerankingModel
        );
        console.log(`Reranked to ${searchResults.length} results`);
      } catch (error) {
        console.warn('Reranking failed, using original results:', error);
      }
    }
    
    // Step 4: Prepare context and generate response
    console.log('Step 4: Generating response...');
    const contextChunks = prepareContext(searchResults, finalConfig.maxContextLength);
    
    const ragResult = await generateRAGResponse(
      request.query,
      contextChunks.map(chunk => ({ content: chunk.content })),
      {
        model: finalConfig.chatModel,
        maxTokens: finalConfig.maxTokens,
        temperature: finalConfig.temperature,
      }
    );
    
    // Step 5: Calculate confidence score
    const confidence = calculateConfidenceScore(searchResults, ragResult);
    
    const response: RAGResponse = {
      ...ragResult,
      sources: searchResults,
      confidence,
    };
    
    console.log(`RAG query completed successfully. Confidence: ${Math.round(confidence * 100)}%`);
    
    return {
      success: true,
      message: 'Query executed successfully',
      data: response,
    };
  } catch (error) {
    console.error('RAG query execution error:', error);
    return {
      success: false,
      message: 'Failed to execute query',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Prepare context chunks for response generation
 */
function prepareContext(
  searchResults: SearchResult[],
  maxContextLength: number
): SearchResult[] {
  const contextChunks: SearchResult[] = [];
  let totalLength = 0;
  
  // Sort by relevance score
  const sortedResults = [...searchResults].sort((a, b) => b.score - a.score);
  
  for (const result of sortedResults) {
    const chunkLength = result.content.length;
    
    // Check if adding this chunk would exceed the context limit
    if (totalLength + chunkLength > maxContextLength) {
      // Try to include a truncated version if there's still space
      const remainingSpace = maxContextLength - totalLength;
      if (remainingSpace > 100) { // Only include if we can fit at least 100 characters
        const truncatedContent = result.content.substring(0, remainingSpace - 3) + '...';
        contextChunks.push({
          ...result,
          content: truncatedContent,
        });
      }
      break;
    }
    
    contextChunks.push(result);
    totalLength += chunkLength;
  }
  
  return contextChunks;
}

/**
 * Calculate confidence score based on search results and response quality
 */
function calculateConfidenceScore(
  searchResults: SearchResult[],
  ragResult: { answer: string }
): number {
  if (searchResults.length === 0) {
    return 0;
  }
  
  // Base confidence on average similarity score
  const avgScore = searchResults.reduce((sum, result) => sum + result.score, 0) / searchResults.length;
  
  // Adjust based on number of sources
  const sourcesFactor = Math.min(searchResults.length / 5, 1); // Normalize to max 5 sources
  
  // Adjust based on response length (longer responses generally indicate more comprehensive answers)
  const responseLength = ragResult.answer.length;
  const lengthFactor = Math.min(responseLength / 500, 1); // Normalize to 500 characters
  
  // Combine factors
  const confidence = (avgScore * 0.6) + (sourcesFactor * 0.2) + (lengthFactor * 0.2);
  
  return Math.min(Math.max(confidence, 0), 1); // Clamp between 0 and 1
}

/**
 * Enhanced RAG query with conversation context
 */
export async function executeConversationalRAG(
  query: string,
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }> = [],
  config: Partial<RAGConfig> = {}
): Promise<QueryResponse> {
  try {
    // Enhance query with conversation context
    const contextualQuery = enhanceQueryWithHistory(query, conversationHistory);
    
    const request: QueryRequest = {
      query: contextualQuery,
      topK: config.topK,
      includeMetadata: true,
      rerank: config.useReranking,
    };
    
    return await executeRAGQuery(request, config);
  } catch (error) {
    console.error('Conversational RAG error:', error);
    return {
      success: false,
      message: 'Failed to execute conversational query',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Enhance query with conversation history for better context
 */
function enhanceQueryWithHistory(
  query: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>
): string {
  if (history.length === 0) {
    return query;
  }
  
  // Get the last few interactions for context
  const recentHistory = history.slice(-6); // Last 3 exchanges
  
  // Check if current query has pronouns or references that need context
  const needsContext = /\b(it|this|that|they|them|these|those|he|she|him|her)\b/i.test(query);
  
  if (!needsContext) {
    return query;
  }
  
  // Build context from recent history
  const contextParts: string[] = [];
  recentHistory.forEach(item => {
    if (item.role === 'user') {
      contextParts.push(`Previous question: ${item.content}`);
    }
  });
  
  if (contextParts.length > 0) {
    return `${contextParts.join(' ')} Current question: ${query}`;
  }
  
  return query;
}

/**
 * Multi-query RAG for complex questions
 */
export async function executeMultiQueryRAG(
  queries: string[],
  config: Partial<RAGConfig> = {}
): Promise<QueryResponse> {
  try {
    console.log(`Executing multi-query RAG with ${queries.length} queries`);
    
    const finalConfig = { ...DEFAULT_RAG_CONFIG, ...config };
    
    // Execute all queries in parallel
    const queryPromises = queries.map(query => 
      executeRAGQuery({ query }, finalConfig)
    );
    
    const results = await Promise.all(queryPromises);
    
    // Combine successful results
    const successfulResults = results.filter(r => r.success && r.data);
    
    if (successfulResults.length === 0) {
      return {
        success: false,
        message: 'No successful results from multi-query execution',
      };
    }
    
    // Merge sources and remove duplicates
    const allSources: SearchResult[] = [];
    const seenIds = new Set<string>();
    
    successfulResults.forEach(result => {
      if (result.data?.sources) {
        result.data.sources.forEach(source => {
          if (!seenIds.has(source.id)) {
            seenIds.add(source.id);
            allSources.push(source);
          }
        });
      }
    });
    
    // Sort by score and take top results
    const topSources = allSources
      .sort((a, b) => b.score - a.score)
      .slice(0, finalConfig.topK);
    
    // Generate comprehensive response
    const combinedQuery = queries.join(' ');
    const contextChunks = prepareContext(topSources, finalConfig.maxContextLength);
    
    const ragResult = await generateRAGResponse(
      `Please provide a comprehensive answer that addresses these related questions: ${combinedQuery}`,
      contextChunks.map(chunk => ({ content: chunk.content })),
      {
        model: finalConfig.chatModel,
        maxTokens: finalConfig.maxTokens * 1.5, // Allow more tokens for comprehensive response
        temperature: finalConfig.temperature,
      }
    );
    
    const confidence = calculateConfidenceScore(topSources, ragResult);
    
    return {
      success: true,
      message: 'Multi-query RAG executed successfully',
      data: {
        ...ragResult,
        sources: topSources,
        confidence,
      },
    };
  } catch (error) {
    console.error('Multi-query RAG error:', error);
    return {
      success: false,
      message: 'Failed to execute multi-query RAG',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * RAG query with custom filters
 */
export async function executeFilteredRAG(
  query: string,
  filters: {
    documentIds?: string[];
    dateRange?: { start: Date; end: Date };
    contentType?: string[];
    minScore?: number;
  },
  config: Partial<RAGConfig> = {}
): Promise<QueryResponse> {
  try {
    const finalConfig = { ...DEFAULT_RAG_CONFIG, ...config };
    
    // Build Pinecone filter
    const pineconeFilter: Record<string, any> = {};
    
    if (filters.documentIds && filters.documentIds.length > 0) {
      pineconeFilter.documentId = { $in: filters.documentIds };
    }
    
    // Execute query with filters
    const searchQuery: SearchQuery = {
      query,
      topK: finalConfig.topK,
      threshold: filters.minScore || finalConfig.similarityThreshold,
      filter: Object.keys(pineconeFilter).length > 0 ? pineconeFilter : undefined,
    };
    
    const request: QueryRequest = {
      query,
      topK: finalConfig.topK,
    };
    
    return await executeRAGQuery(request, { ...config, ...{ topK: finalConfig.topK } });
  } catch (error) {
    console.error('Filtered RAG error:', error);
    return {
      success: false,
      message: 'Failed to execute filtered query',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Get RAG pipeline health status
 */
export async function getRAGHealthStatus(): Promise<{
  status: 'healthy' | 'degraded' | 'unhealthy';
  components: {
    openai: boolean;
    pinecone: boolean;
    cohere: boolean;
  };
  message: string;
}> {
  const components = {
    openai: false,
    pinecone: false,
    cohere: false,
  };
  
  try {
    // Test OpenAI connection
    try {
      await generateQueryEmbedding('test', { provider: 'openai' });
      components.openai = true;
    } catch (error) {
      console.warn('OpenAI health check failed:', error);
    }
    
    // Test Pinecone connection
    try {
      const { getPineconeClient } = await import('./pinecone');
      const client = getPineconeClient();
      await client.listIndexes();
      components.pinecone = true;
    } catch (error) {
      console.warn('Pinecone health check failed:', error);
    }
    
    // Test Cohere connection
    try {
      const { validateCohereKey } = await import('./cohere');
      components.cohere = await validateCohereKey();
    } catch (error) {
      console.warn('Cohere health check failed:', error);
    }
    
    const healthyComponents = Object.values(components).filter(Boolean).length;
    const totalComponents = Object.keys(components).length;
    
    let status: 'healthy' | 'degraded' | 'unhealthy';
    let message: string;
    
    if (healthyComponents === totalComponents) {
      status = 'healthy';
      message = 'All RAG components are operational';
    } else if (healthyComponents >= 2) {
      status = 'degraded';
      message = `${healthyComponents}/${totalComponents} RAG components are operational`;
    } else {
      status = 'unhealthy';
      message = `Only ${healthyComponents}/${totalComponents} RAG components are operational`;
    }
    
    return { status, components, message };
  } catch (error) {
    return {
      status: 'unhealthy',
      components,
      message: `Health check failed: ${error}`,
    };
  }
}