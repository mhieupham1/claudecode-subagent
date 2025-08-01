import OpenAI from 'openai';
import { EmbeddingRequest, EmbeddingResponse, RAGResponse } from '@/types';

/**
 * OpenAI integration for embeddings and chat completion
 */

let openaiClient: OpenAI | null = null;

export function getOpenAIClient(): OpenAI {
  if (!openaiClient) {
    if (!process.env.OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY environment variable is required');
    }
    
    openaiClient = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }
  
  return openaiClient;
}

/**
 * Generate embeddings for text using OpenAI's embedding models
 */
export async function generateEmbedding(
  request: EmbeddingRequest
): Promise<EmbeddingResponse> {
  try {
    const client = getOpenAIClient();
    const model = request.model || 'text-embedding-3-small';
    
    const response = await client.embeddings.create({
      model,
      input: request.text,
      encoding_format: 'float',
    });
    
    if (!response.data || response.data.length === 0) {
      throw new Error('No embedding generated');
    }
    
    return {
      embedding: response.data[0].embedding,
      tokenCount: response.usage?.total_tokens || 0,
    };
  } catch (error) {
    console.error('OpenAI embedding error:', error);
    throw new Error(`Failed to generate embedding: ${error}`);
  }
}

/**
 * Generate embeddings for multiple texts in batch
 */
export async function generateBatchEmbeddings(
  texts: string[],
  model: string = 'text-embedding-3-small'
): Promise<EmbeddingResponse[]> {
  try {
    const client = getOpenAIClient();
    
    // OpenAI has a limit on batch size, so we might need to chunk
    const batchSize = 100;
    const results: EmbeddingResponse[] = [];
    
    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize);
      
      const response = await client.embeddings.create({
        model,
        input: batch,
        encoding_format: 'float',
      });
      
      const batchResults = response.data.map((item, index) => ({
        embedding: item.embedding,
        tokenCount: Math.ceil(batch[index].length / 4), // Rough estimation
      }));
      
      results.push(...batchResults);
    }
    
    return results;
  } catch (error) {
    console.error('OpenAI batch embedding error:', error);
    throw new Error(`Failed to generate batch embeddings: ${error}`);
  }
}

/**
 * Generate chat completion using OpenAI's chat models
 */
export async function generateChatCompletion(
  systemPrompt: string,
  userPrompt: string,
  context: string[],
  model: string = 'gpt-3.5-turbo',
  maxTokens: number = 1000,
  temperature: number = 0.1
): Promise<{
  answer: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}> {
  try {
    const client = getOpenAIClient();
    
    // Construct the context section
    const contextSection = context.length > 0 
      ? `\n\nContext:\n${context.map((c, i) => `[${i + 1}] ${c}`).join('\n\n')}`
      : '';
    
    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      {
        role: 'system',
        content: systemPrompt,
      },
      {
        role: 'user',
        content: userPrompt + contextSection,
      },
    ];
    
    const response = await client.chat.completions.create({
      model,
      messages,
      max_tokens: maxTokens,
      temperature,
      top_p: 1,
      frequency_penalty: 0,
      presence_penalty: 0,
    });
    
    const choice = response.choices[0];
    if (!choice || !choice.message?.content) {
      throw new Error('No response generated');
    }
    
    return {
      answer: choice.message.content,
      promptTokens: response.usage?.prompt_tokens || 0,
      completionTokens: response.usage?.completion_tokens || 0,
      totalTokens: response.usage?.total_tokens || 0,
    };
  } catch (error) {
    console.error('OpenAI chat completion error:', error);
    throw new Error(`Failed to generate chat completion: ${error}`);
  }
}

/**
 * Generate a response using the RAG pipeline with OpenAI
 */
export async function generateRAGResponse(
  query: string,
  relevantChunks: Array<{ content: string; metadata?: any }>,
  options: {
    model?: string;
    maxTokens?: number;
    temperature?: number;
    includeMetadata?: boolean;
  } = {}
): Promise<Omit<RAGResponse, 'sources' | 'confidence'>> {
  const {
    model = 'gpt-3.5-turbo',
    maxTokens = 1000,
    temperature = 0.1,
    includeMetadata = false,
  } = options;
  
  const systemPrompt = `You are a helpful AI assistant that answers questions based on the provided context. 
Follow these guidelines:
1. Answer directly and concisely based on the context provided
2. If the context doesn't contain enough information to answer the question, say so clearly
3. Don't make up information that isn't in the context
4. Cite specific parts of the context when relevant
5. If multiple perspectives exist in the context, acknowledge them
6. Be precise and factual in your responses`;
  
  const contextTexts = relevantChunks.map((chunk, index) => {
    const metadata = includeMetadata && chunk.metadata 
      ? ` (Source: ${chunk.metadata.filename || 'Unknown'})`
      : '';
    return `${chunk.content}${metadata}`;
  });
  
  const result = await generateChatCompletion(
    systemPrompt,
    query,
    contextTexts,
    model,
    maxTokens,
    temperature
  );
  
  return {
    answer: result.answer,
    model,
    promptTokens: result.promptTokens,
    completionTokens: result.completionTokens,
    totalTokens: result.totalTokens,
  };
}

/**
 * Validate OpenAI API key
 */
export async function validateOpenAIKey(): Promise<boolean> {
  try {
    const client = getOpenAIClient();
    
    // Test with a simple embedding request
    await client.embeddings.create({
      model: 'text-embedding-3-small',
      input: 'test',
    });
    
    return true;
  } catch (error) {
    console.error('OpenAI API key validation failed:', error);
    return false;
  }
}

/**
 * Get available OpenAI models
 */
export async function getAvailableModels(): Promise<string[]> {
  try {
    const client = getOpenAIClient();
    const response = await client.models.list();
    
    return response.data
      .filter(model => 
        model.id.includes('gpt') || 
        model.id.includes('text-embedding')
      )
      .map(model => model.id)
      .sort();
  } catch (error) {
    console.error('Failed to fetch OpenAI models:', error);
    return [];
  }
}

/**
 * Estimate token count for text (rough approximation)
 */
export function estimateTokens(text: string): number {
  // This is a rough approximation. For production use, consider using tiktoken
  return Math.ceil(text.length / 4);
}

/**
 * Calculate cost for API usage
 */
export function calculateCost(
  model: string,
  promptTokens: number,
  completionTokens: number = 0
): number {
  // Pricing as of 2024 (update these values based on current pricing)
  const pricing: Record<string, { prompt: number; completion: number }> = {
    'gpt-3.5-turbo': { prompt: 0.0015, completion: 0.002 },
    'gpt-4': { prompt: 0.03, completion: 0.06 },
    'gpt-4-turbo-preview': { prompt: 0.01, completion: 0.03 },
    'text-embedding-3-small': { prompt: 0.00002, completion: 0 },
    'text-embedding-3-large': { prompt: 0.00013, completion: 0 },
    'text-embedding-ada-002': { prompt: 0.0001, completion: 0 },
  };
  
  const modelPricing = pricing[model];
  if (!modelPricing) {
    return 0;
  }
  
  const promptCost = (promptTokens / 1000) * modelPricing.prompt;
  const completionCost = (completionTokens / 1000) * modelPricing.completion;
  
  return promptCost + completionCost;
}