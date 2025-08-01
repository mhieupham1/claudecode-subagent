import { NextApiRequest, NextApiResponse } from 'next';
import { QueryRequest, QueryResponse } from '@/types';
import { executeRAGQuery, executeConversationalRAG, executeMultiQueryRAG } from '@/lib/rag-pipeline';

/**
 * API endpoint for RAG queries
 * POST /api/query
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<QueryResponse>
) {
  if (req.method !== 'POST') {
    return res.status(405).json({
      success: false,
      message: 'Method not allowed. Use POST.',
    });
  }

  try {
    const request: QueryRequest & {
      conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>;
      multiQuery?: boolean;
      queries?: string[];
    } = req.body;

    // Validate request
    const validation = validateQueryRequest(request);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.error || 'Invalid query request',
      });
    }

    console.log(`Executing RAG query: "${request.query}"`);

    // Determine query type and execute accordingly
    let result: QueryResponse;

    if (request.multiQuery && request.queries && request.queries.length > 1) {
      // Multi-query RAG
      console.log(`Executing multi-query RAG with ${request.queries.length} queries`);
      result = await executeMultiQueryRAG(request.queries, {
        topK: request.topK,
        useReranking: request.rerank,
        indexName: process.env.PINECONE_INDEX_NAME || 'rag-documents',
      });
    } else if (request.conversationHistory && request.conversationHistory.length > 0) {
      // Conversational RAG
      console.log('Executing conversational RAG with history');
      result = await executeConversationalRAG(
        request.query,
        request.conversationHistory,
        {
          topK: request.topK,
          useReranking: request.rerank,
          indexName: process.env.PINECONE_INDEX_NAME || 'rag-documents',
        }
      );
    } else {
      // Standard RAG query
      result = await executeRAGQuery(request, {
        topK: request.topK || 10,
        useReranking: request.rerank !== false, // Default to true
        indexName: process.env.PINECONE_INDEX_NAME || 'rag-documents',
        embeddingProvider: 'openai',
        embeddingModel: 'text-embedding-3-small',
        chatModel: 'gpt-3.5-turbo',
        maxTokens: 1000,
        temperature: 0.1,
        similarityThreshold: 0.7,
      });
    }

    // Log query result
    if (result.success && result.data) {
      console.log(`Query completed successfully:`);
      console.log(`- Sources found: ${result.data.sources.length}`);
      console.log(`- Confidence: ${Math.round(result.data.confidence * 100)}%`);
      console.log(`- Tokens used: ${result.data.totalTokens}`);
    } else {
      console.log(`Query failed: ${result.message}`);
    }

    return res.status(result.success ? 200 : 500).json(result);

  } catch (error) {
    console.error('Query API error:', error);
    
    return res.status(500).json({
      success: false,
      message: 'Internal server error during query processing',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
}

/**
 * Validate query request parameters
 */
function validateQueryRequest(request: any): {
  isValid: boolean;
  error?: string;
} {
  // Check required fields
  if (!request.query || typeof request.query !== 'string') {
    return { isValid: false, error: 'Query string is required' };
  }

  if (request.query.trim().length === 0) {
    return { isValid: false, error: 'Query cannot be empty' };
  }

  if (request.query.length > 1000) {
    return { isValid: false, error: 'Query is too long (max 1000 characters)' };
  }

  // Validate optional parameters
  if (request.topK !== undefined) {
    if (typeof request.topK !== 'number' || request.topK < 1 || request.topK > 50) {
      return { isValid: false, error: 'topK must be a number between 1 and 50' };
    }
  }

  if (request.includeMetadata !== undefined && typeof request.includeMetadata !== 'boolean') {
    return { isValid: false, error: 'includeMetadata must be a boolean' };
  }

  if (request.rerank !== undefined && typeof request.rerank !== 'boolean') {
    return { isValid: false, error: 'rerank must be a boolean' };
  }

  // Validate conversation history if provided
  if (request.conversationHistory !== undefined) {
    if (!Array.isArray(request.conversationHistory)) {
      return { isValid: false, error: 'conversationHistory must be an array' };
    }

    for (const item of request.conversationHistory) {
      if (!item.role || !item.content) {
        return { isValid: false, error: 'Each conversation history item must have role and content' };
      }

      if (!['user', 'assistant'].includes(item.role)) {
        return { isValid: false, error: 'Conversation history role must be either "user" or "assistant"' };
      }

      if (typeof item.content !== 'string') {
        return { isValid: false, error: 'Conversation history content must be a string' };
      }
    }

    if (request.conversationHistory.length > 20) {
      return { isValid: false, error: 'Conversation history is too long (max 20 items)' };
    }
  }

  // Validate multi-query parameters
  if (request.multiQuery === true) {
    if (!request.queries || !Array.isArray(request.queries)) {
      return { isValid: false, error: 'queries array is required when multiQuery is true' };
    }

    if (request.queries.length < 2 || request.queries.length > 10) {
      return { isValid: false, error: 'queries array must contain 2-10 queries for multi-query' };
    }

    for (const query of request.queries) {
      if (typeof query !== 'string' || query.trim().length === 0) {
        return { isValid: false, error: 'All queries must be non-empty strings' };
      }
    }
  }

  return { isValid: true };
}

/**
 * Rate limiting middleware (simple in-memory implementation)
 */
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();

function checkRateLimit(ip: string, maxRequests: number = 60, windowMs: number = 60000): boolean {
  const now = Date.now();
  const clientData = rateLimitMap.get(ip);

  if (!clientData || now > clientData.resetTime) {
    // Reset or initialize
    rateLimitMap.set(ip, { count: 1, resetTime: now + windowMs });
    return true;
  }

  if (clientData.count >= maxRequests) {
    return false; // Rate limit exceeded
  }

  clientData.count++;
  return true;
}

/**
 * Clean up old rate limit entries
 */
setInterval(() => {
  const now = Date.now();
  for (const [ip, data] of rateLimitMap.entries()) {
    if (now > data.resetTime) {
      rateLimitMap.delete(ip);
    }
  }
}, 60000); // Clean up every minute