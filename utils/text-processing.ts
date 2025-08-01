/**
 * Text processing utilities for document preparation and cleaning
 */

export interface TextProcessingOptions {
  removeExtraWhitespace: boolean;
  removeSpecialChars: boolean;
  preserveFormatting: boolean;
  minWordLength: number;
  maxWordLength: number;
  stopWords: string[];
  customReplacements: Record<string, string>;
}

export const DEFAULT_TEXT_PROCESSING_OPTIONS: TextProcessingOptions = {
  removeExtraWhitespace: true,
  removeSpecialChars: false,
  preserveFormatting: true,
  minWordLength: 1,
  maxWordLength: 50,
  stopWords: [],
  customReplacements: {}
};

/**
 * Cleans and normalizes text content
 */
export function cleanText(
  text: string,
  options: Partial<TextProcessingOptions> = {}
): string {
  const config = { ...DEFAULT_TEXT_PROCESSING_OPTIONS, ...options };
  let cleaned = text;
  
  // Apply custom replacements first
  Object.entries(config.customReplacements).forEach(([search, replace]) => {
    cleaned = cleaned.replace(new RegExp(search, 'g'), replace);
  });
  
  // Remove extra whitespace
  if (config.removeExtraWhitespace) {
    cleaned = cleaned
      .replace(/\s+/g, ' ') // Multiple spaces to single space
      .replace(/\n\s*\n/g, '\n\n') // Multiple newlines to double newline
      .trim();
  }
  
  // Remove special characters (but preserve basic punctuation)
  if (config.removeSpecialChars) {
    cleaned = cleaned.replace(/[^\w\s.,;:!?\-'"()[\]{}]/g, '');
  }
  
  // Filter words by length
  if (config.minWordLength > 1 || config.maxWordLength < 50) {
    const words = cleaned.split(/\s+/);
    const filteredWords = words.filter(word => {
      const cleanWord = word.replace(/[^\w]/g, '');
      return cleanWord.length >= config.minWordLength && 
             cleanWord.length <= config.maxWordLength;
    });
    cleaned = filteredWords.join(' ');
  }
  
  return cleaned;
}

/**
 * Extracts text content from various file formats
 */
export async function extractTextFromFile(
  file: Buffer,
  mimeType: string,
  filename: string
): Promise<string> {
  try {
    switch (mimeType) {
      case 'application/pdf':
        return await extractTextFromPDF(file);
      case 'text/plain':
      case 'text/markdown':
        return file.toString('utf-8');
      case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
        // For DOCX files, you'd need additional processing
        throw new Error('DOCX processing not implemented yet');
      default:
        // Try to parse as text
        return file.toString('utf-8');
    }
  } catch (error) {
    throw new Error(`Failed to extract text from ${filename}: ${error}`);
  }
}

/**
 * Extracts text from PDF using pdf-parse
 */
async function extractTextFromPDF(buffer: Buffer): Promise<string> {
  try {
    const pdfParse = require('pdf-parse');
    const data = await pdfParse(buffer);
    return data.text;
  } catch (error) {
    throw new Error(`PDF parsing failed: ${error}`);
  }
}

/**
 * Detects the language of text content
 */
export function detectLanguage(text: string): string {
  // Simple language detection based on character patterns
  // In production, use a proper language detection library
  
  const sample = text.slice(0, 1000).toLowerCase();
  
  // Check for common patterns
  const patterns = {
    english: /\b(the|and|or|but|in|on|at|to|for|of|with|by)\b/g,
    spanish: /\b(el|la|los|las|y|o|pero|en|con|por|para|de)\b/g,
    french: /\b(le|la|les|et|ou|mais|dans|sur|avec|par|pour|de)\b/g,
    german: /\b(der|die|das|und|oder|aber|in|auf|mit|durch|für|von)\b/g,
  };
  
  let maxMatches = 0;
  let detectedLanguage = 'unknown';
  
  Object.entries(patterns).forEach(([lang, pattern]) => {
    const matches = (sample.match(pattern) || []).length;
    if (matches > maxMatches) {
      maxMatches = matches;
      detectedLanguage = lang;
    }
  });
  
  return maxMatches > 5 ? detectedLanguage : 'unknown';
}

/**
 * Generates a summary of the text content
 */
export function generateTextSummary(text: string, maxLength: number = 200): string {
  if (text.length <= maxLength) {
    return text;
  }
  
  // Extract first few sentences
  const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
  let summary = '';
  
  for (const sentence of sentences) {
    if ((summary + sentence).length > maxLength) {
      break;
    }
    summary += sentence.trim() + '. ';
  }
  
  return summary.trim() || text.slice(0, maxLength) + '...';
}

/**
 * Extracts key statistics from text
 */
export interface TextStats {
  characterCount: number;
  wordCount: number;
  sentenceCount: number;
  paragraphCount: number;
  averageWordsPerSentence: number;
  averageSentencesPerParagraph: number;
  readabilityScore: number;
  topWords: Array<{ word: string; count: number }>;
}

export function getTextStatistics(text: string): TextStats {
  const words = text.split(/\s+/).filter(word => word.length > 0);
  const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
  const paragraphs = text.split(/\n\s*\n/).filter(p => p.trim().length > 0);
  
  // Word frequency analysis
  const wordFreq = new Map<string, number>();
  words.forEach(word => {
    const cleanWord = word.toLowerCase().replace(/[^\w]/g, '');
    if (cleanWord.length > 2) {
      wordFreq.set(cleanWord, (wordFreq.get(cleanWord) || 0) + 1);
    }
  });
  
  const topWords = Array.from(wordFreq.entries())
    .sort(([, a], [, b]) => b - a)
    .slice(0, 10)
    .map(([word, count]) => ({ word, count }));
  
  // Simple readability score (based on average sentence length)
  const avgWordsPerSentence = words.length / Math.max(sentences.length, 1);
  const readabilityScore = Math.max(0, 100 - (avgWordsPerSentence - 15) * 2);
  
  return {
    characterCount: text.length,
    wordCount: words.length,
    sentenceCount: sentences.length,
    paragraphCount: paragraphs.length,
    averageWordsPerSentence: avgWordsPerSentence,
    averageSentencesPerParagraph: sentences.length / Math.max(paragraphs.length, 1),
    readabilityScore: Math.round(readabilityScore),
    topWords
  };
}

/**
 * Preprocesses text for embedding generation
 */
export function preprocessForEmbedding(text: string): string {
  return cleanText(text, {
    removeExtraWhitespace: true,
    removeSpecialChars: false,
    preserveFormatting: false,
    minWordLength: 2,
    maxWordLength: 100,
    stopWords: [],
    customReplacements: {
      // Common replacements for better embeddings
      '\\b(https?://\\S+)': '[URL]',
      '\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Z|a-z]{2,}\\b': '[EMAIL]',
      '\\b\\d{4}-\\d{2}-\\d{2}\\b': '[DATE]',
      '\\b\\d+\\.\\d+\\b': '[NUMBER]'
    }
  });
}

/**
 * Validates text content quality
 */
export function validateTextQuality(text: string): {
  isValid: boolean;
  issues: string[];
  score: number;
} {
  const issues: string[] = [];
  let score = 100;
  
  // Check minimum length
  if (text.length < 10) {
    issues.push('Text is too short');
    score -= 50;
  }
  
  // Check for excessive repetition
  const words = text.toLowerCase().split(/\s+/);
  const uniqueWords = new Set(words);
  const repetitionRatio = uniqueWords.size / words.length;
  
  if (repetitionRatio < 0.3) {
    issues.push('Text has excessive repetition');
    score -= 30;
  }
  
  // Check for proper sentence structure
  const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
  const avgSentenceLength = text.length / sentences.length;
  
  if (avgSentenceLength > 500) {
    issues.push('Sentences are too long');
    score -= 20;
  }
  
  if (avgSentenceLength < 10) {
    issues.push('Sentences are too short');
    score -= 20;
  }
  
  // Check character encoding issues
  if (text.includes('�') || text.includes('\uFFFD')) {
    issues.push('Text contains encoding issues');
    score -= 40;
  }
  
  return {
    isValid: score >= 50,
    issues,
    score: Math.max(0, score)
  };
}

/**
 * Removes common stop words from text
 */
export const COMMON_STOP_WORDS = [
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from',
  'has', 'he', 'in', 'is', 'it', 'its', 'of', 'on', 'that', 'the',
  'to', 'was', 'were', 'will', 'with', 'would', 'you', 'your'
];

export function removeStopWords(
  text: string,
  stopWords: string[] = COMMON_STOP_WORDS
): string {
  const words = text.split(/\s+/);
  const stopWordsSet = new Set(stopWords.map(w => w.toLowerCase()));
  
  const filteredWords = words.filter(word => {
    const cleanWord = word.toLowerCase().replace(/[^\w]/g, '');
    return !stopWordsSet.has(cleanWord);
  });
  
  return filteredWords.join(' ');
}