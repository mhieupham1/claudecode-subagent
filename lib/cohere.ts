import { CohereApi } from 'cohere-ai';
import { SearchResult } from '@/types';

/**
 * Cohere integration for reranking search results
 */

let cohereClient: CohereApi | null = null;

export function getCohereClient(): CohereApi {
  if (!cohereClient) {
    if (!process.env.COHERE_API_KEY) {
      throw new Error('COHERE_API_KEY environment variable is required');
    }
    
    cohereClient = new CohereApi({
      token: process.env.COHERE_API_KEY,
    });
  }
  
  return cohereClient;
}

/**
 * Rerank search results using Cohere's rerank model
 */
export async function rerankResults(
  query: string,
  results: SearchResult[],
  topK?: number,
  model: string = 'rerank-english-v2.0'
): Promise<SearchResult[]> {
  try {
    if (results.length === 0) {
      return [];
    }
    
    const client = getCohereClient();
    
    // Prepare documents for reranking
    const documents = results.map(result => result.content);
    
    const response = await client.rerank({
      model,
      query,
      documents,
      topN: topK || results.length,
    });
    
    if (!response.results) {
      return results;
    }
    
    // Map reranked results back to SearchResult format
    const rerankedResults: SearchResult[] = response.results.map(result => {
      const originalResult = results[result.index];
      return {
        ...originalResult,
        score: result.relevanceScore, // Update with Cohere's relevance score
      };
    });
    
    return rerankedResults;
  } catch (error) {
    console.error('Cohere rerank error:', error);
    // Return original results if reranking fails
    console.warn('Falling back to original results due to rerank error');
    return results;
  }
}

/**
 * Generate embeddings using Cohere (alternative to OpenAI)
 */
export async function generateCohereEmbeddings(
  texts: string[],
  model: string = 'embed-english-v3.0',
  inputType: 'search_document' | 'search_query' | 'classification' | 'clustering' = 'search_document'
): Promise<number[][]> {
  try {
    const client = getCohereClient();
    
    const response = await client.embed({
      texts,
      model,
      inputType,
    });
    
    if (!response.embeddings) {
      throw new Error('No embeddings returned from Cohere');
    }
    
    return response.embeddings;
  } catch (error) {
    console.error('Cohere embedding error:', error);
    throw new Error(`Failed to generate Cohere embeddings: ${error}`);
  }
}

/**
 * Generate text using Cohere's generation models
 */
export async function generateText(
  prompt: string,
  options: {
    model?: string;
    maxTokens?: number;
    temperature?: number;
    topK?: number;
    topP?: number;
    stopSequences?: string[];
  } = {}
): Promise<{
  text: string;
  likelihood: number;
  tokens: number;
}> {
  try {
    const client = getCohereClient();
    
    const response = await client.generate({
      model: options.model || 'command',
      prompt,
      maxTokens: options.maxTokens || 1000,
      temperature: options.temperature || 0.1,
      k: options.topK || 0,
      p: options.topP || 0.75,
      stopSequences: options.stopSequences,
      returnLikelihoods: 'GENERATION',
    });
    
    if (!response.generations || response.generations.length === 0) {
      throw new Error('No text generated');
    }
    
    const generation = response.generations[0];
    
    return {
      text: generation.text,
      likelihood: generation.likelihood || 0,
      tokens: generation.text.split(/\s+/).length, // Rough token estimate
    };
  } catch (error) {
    console.error('Cohere generation error:', error);
    throw new Error(`Failed to generate text with Cohere: ${error}`);
  }
}

/**
 * Use Cohere's chat API for conversational responses
 */
export async function generateChatResponse(
  message: string,
  chatHistory: Array<{ role: 'USER' | 'CHATBOT'; message: string }> = [],
  options: {
    model?: string;
    temperature?: number;
    maxTokens?: number;
    documents?: Array<{ title: string; snippet: string }>;
  } = {}
): Promise<{
  text: string;
  citations?: Array<{ start: number; end: number; text: string; documentIds: string[] }>;
  documents?: Array<{ id: string; title: string; snippet: string; url?: string }>;
}> {
  try {
    const client = getCohereClient();
    
    const response = await client.chat({
      model: options.model || 'command',
      message,
      chatHistory,
      temperature: options.temperature || 0.1,
      maxTokens: options.maxTokens || 1000,
      documents: options.documents,
    });
    
    return {
      text: response.text,
      citations: response.citations,
      documents: response.documents,
    };
  } catch (error) {
    console.error('Cohere chat error:', error);
    throw new Error(`Failed to generate chat response with Cohere: ${error}`);
  }
}

/**
 * Classify text using Cohere's classification models
 */
export async function classifyText(
  inputs: string[],
  examples: Array<{ text: string; label: string }>,
  options: {
    model?: string;
    truncate?: 'NONE' | 'START' | 'END';
  } = {}
): Promise<Array<{
  input: string;
  prediction: string;
  confidence: number;
  labels: Record<string, { confidence: number }>;
}>> {
  try {
    const client = getCohereClient();
    
    const response = await client.classify({
      model: options.model || 'embed-english-v2.0',
      inputs,
      examples,
      truncate: options.truncate || 'END',
    });
    
    if (!response.classifications) {
      throw new Error('No classifications returned');
    }
    
    return response.classifications.map(classification => ({
      input: classification.input,
      prediction: classification.prediction,
      confidence: classification.confidence,
      labels: classification.labels || {},
    }));
  } catch (error) {
    console.error('Cohere classification error:', error);
    throw new Error(`Failed to classify text with Cohere: ${error}`);
  }
}

/**
 * Detect language of text using Cohere
 */
export async function detectLanguage(
  texts: string[]
): Promise<Array<{ text: string; language: string; confidence: number }>> {
  try {
    const client = getCohereClient();
    
    const response = await client.detectLanguage({
      texts,
    });
    
    if (!response.results) {
      throw new Error('No language detection results returned');
    }
    
    return response.results.map((result, index) => ({
      text: texts[index],
      language: result.languageCode,
      confidence: result.languageName ? 1.0 : 0.0, // Simplified confidence
    }));
  } catch (error) {
    console.error('Cohere language detection error:', error);
    throw new Error(`Failed to detect language with Cohere: ${error}`);
  }
}

/**
 * Summarize text using Cohere's summarization
 */
export async function summarizeText(
  text: string,
  options: {
    model?: string;
    length?: 'short' | 'medium' | 'long';
    format?: 'paragraph' | 'bullets';
    temperature?: number;
    additionalCommand?: string;
  } = {}
): Promise<{
  summary: string;
  id: string;
}> {
  try {
    const client = getCohereClient();
    
    const response = await client.summarize({
      text,
      model: options.model || 'summarize-xlarge',
      length: options.length || 'medium',
      format: options.format || 'paragraph',
      temperature: options.temperature || 0.1,
      additionalCommand: options.additionalCommand,
    });
    
    return {
      summary: response.summary,
      id: response.id,
    };
  } catch (error) {
    console.error('Cohere summarization error:', error);
    throw new Error(`Failed to summarize text with Cohere: ${error}`);
  }
}

/**
 * Validate Cohere API key
 */
export async function validateCohereKey(): Promise<boolean> {
  try {
    const client = getCohereClient();
    
    // Test with a simple generation request
    await client.generate({
      model: 'command',
      prompt: 'test',
      maxTokens: 1,
    });
    
    return true;
  } catch (error) {
    console.error('Cohere API key validation failed:', error);
    return false;
  }
}

/**
 * Get available Cohere models
 */
export async function getAvailableModels(): Promise<string[]> {
  // Cohere doesn't have a direct API to list models, so we return known models
  return [
    'command',
    'command-light',
    'command-nightly',
    'embed-english-v2.0',
    'embed-english-v3.0',
    'embed-multilingual-v3.0',
    'rerank-english-v2.0',
    'rerank-multilingual-v2.0',
    'summarize-xlarge',
    'summarize-medium',
  ];
}

/**
 * Enhanced reranking with custom scoring
 */
export async function advancedRerank(
  query: string,
  results: SearchResult[],
  options: {
    cohereWeight?: number;
    semanticWeight?: number;
    recencyWeight?: number;
    lengthWeight?: number;
    topK?: number;
  } = {}
): Promise<SearchResult[]> {
  try {
    const {
      cohereWeight = 0.7,
      semanticWeight = 0.2,
      recencyWeight = 0.05,
      lengthWeight = 0.05,
      topK = 10,
    } = options;
    
    // Get Cohere reranking scores
    const cohereResults = await rerankResults(query, results, results.length);
    
    // Combine scores with custom weights
    const enhancedResults = results.map((result, index) => {
      const cohereResult = cohereResults.find(cr => cr.id === result.id);
      const cohereScore = cohereResult ? cohereResult.score : result.score;
      
      // Calculate additional factors
      const semanticScore = result.score; // Original similarity score
      const recencyScore = 1.0; // Would need timestamp data
      const lengthScore = Math.min(result.content.length / 1000, 1.0);
      
      const combinedScore = 
        cohereScore * cohereWeight +
        semanticScore * semanticWeight +
        recencyScore * recencyWeight +
        lengthScore * lengthWeight;
      
      return {
        ...result,
        score: combinedScore,
      };
    });
    
    return enhancedResults
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  } catch (error) {
    console.error('Advanced rerank error:', error);
    return results.slice(0, topK);
  }
}