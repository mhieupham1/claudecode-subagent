import React, { useState, useCallback, useRef, useEffect } from 'react';
import { QueryState, QueryResponse, RAGResponse, QueryHistoryItem } from '@/types';
import { LoadingButton, LoadingDots } from './LoadingSpinner';
import { Send, MessageSquare, BookOpen, Clock, Copy, ExternalLink, ChevronDown, ChevronUp } from 'lucide-react';

interface QueryInterfaceProps {
  onQueryComplete?: (response: RAGResponse) => void;
  onQueryError?: (error: string) => void;
  placeholder?: string;
  maxQueryLength?: number;
  showHistory?: boolean;
  showSources?: boolean;
  className?: string;
}

/**
 * Query interface component for RAG system
 */
export default function QueryInterface({
  onQueryComplete,
  onQueryError,
  placeholder = 'Ask a question about your documents...',
  maxQueryLength = 1000,
  showHistory = true,
  showSources = true,
  className = '',
}: QueryInterfaceProps) {
  const [queryState, setQueryState] = useState<QueryState>({
    query: '',
    isQuerying: false,
    result: null,
    error: null,
    history: [],
  });

  const [showSourcesExpanded, setShowSourcesExpanded] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const historyEndRef = useRef<HTMLDivElement>(null);

  // Auto-resize textarea
  const adjustTextareaHeight = useCallback(() => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = 'auto';
      textarea.style.height = `${Math.min(textarea.scrollHeight, 120)}px`;
    }
  }, []);

  useEffect(() => {
    adjustTextareaHeight();
  }, [queryState.query, adjustTextareaHeight]);

  // Scroll to bottom of history
  const scrollToBottom = useCallback(() => {
    historyEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    if (queryState.history.length > 0) {
      scrollToBottom();
    }
  }, [queryState.history.length, scrollToBottom]);

  // Handle query submission
  const handleSubmit = useCallback(async (e?: React.FormEvent) => {
    e?.preventDefault();
    
    if (!queryState.query.trim() || queryState.isQuerying) {
      return;
    }

    const currentQuery = queryState.query.trim();
    
    setQueryState(prev => ({
      ...prev,
      isQuerying: true,
      error: null,
      result: null,
    }));

    try {
      const requestBody = {
        query: currentQuery,
        topK: 10,
        includeMetadata: true,
        rerank: true,
        conversationHistory: queryState.history.slice(-6).map(item => ({
          role: 'user' as const,
          content: item.query,
        })),
      };

      const response = await fetch('/api/query', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      });

      const result: QueryResponse = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Query failed');
      }

      if (!result.data) {
        throw new Error('No data returned from query');
      }

      // Add to history
      const historyItem: QueryHistoryItem = {
        id: Date.now().toString(),
        query: currentQuery,
        response: result.data,
        timestamp: new Date(),
      };

      setQueryState(prev => ({
        ...prev,
        query: '',
        isQuerying: false,
        result: result.data,
        history: [...prev.history, historyItem],
      }));

      onQueryComplete?.(result.data);

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Query failed';
      
      setQueryState(prev => ({
        ...prev,
        isQuerying: false,
        error: errorMessage,
      }));

      onQueryError?.(errorMessage);
    }
  }, [queryState.query, queryState.isQuerying, queryState.history, onQueryComplete, onQueryError]);

  // Handle key press
  const handleKeyPress = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  }, [handleSubmit]);

  // Copy text to clipboard
  const copyToClipboard = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch (error) {
      console.error('Failed to copy to clipboard:', error);
    }
  }, []);

  // Clear history
  const clearHistory = useCallback(() => {
    setQueryState(prev => ({
      ...prev,
      history: [],
      result: null,
      error: null,
    }));
  }, []);

  return (
    <div className={`w-full max-w-4xl mx-auto ${className}`}>
      {/* Query History */}
      {showHistory && queryState.history.length > 0 && (
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-medium text-gray-900 flex items-center">
              <Clock className="w-5 h-5 mr-2" />
              Query History
            </h3>
            <button
              onClick={clearHistory}
              className="text-sm text-gray-500 hover:text-gray-700 transition-colors"
            >
              Clear History
            </button>
          </div>
          
          <div className="space-y-4 max-h-96 overflow-y-auto border rounded-lg p-4 bg-gray-50">
            {queryState.history.map((item) => (
              <div key={item.id} className="bg-white rounded-lg p-4 shadow-sm">
                <div className="flex items-start space-x-3">
                  <MessageSquare className="w-5 h-5 text-primary-600 mt-1 flex-shrink-0" />
                  <div className="flex-1">
                    <p className="font-medium text-gray-900 mb-2">{item.query}</p>
                    <p className="text-gray-700 text-sm leading-relaxed">
                      {item.response.answer}
                    </p>
                    <div className="flex items-center justify-between mt-3 text-xs text-gray-500">
                      <span>{item.timestamp.toLocaleString()}</span>
                      <span>Confidence: {Math.round(item.response.confidence * 100)}%</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
            <div ref={historyEndRef} />
          </div>
        </div>
      )}

      {/* Query Input */}
      <form onSubmit={handleSubmit} className="mb-6">
        <div className="relative">
          <textarea
            ref={textareaRef}
            value={queryState.query}
            onChange={(e) => {
              if (e.target.value.length <= maxQueryLength) {
                setQueryState(prev => ({ ...prev, query: e.target.value }));
              }
            }}
            onKeyPress={handleKeyPress}
            placeholder={placeholder}
            disabled={queryState.isQuerying}
            className="w-full px-4 py-3 pr-12 border border-gray-300 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent disabled:bg-gray-100 disabled:cursor-not-allowed"
            rows={1}
            style={{ minHeight: '48px' }}
          />
          
          <div className="absolute right-2 bottom-2">
            <LoadingButton
              type="submit"
              loading={queryState.isQuerying}
              disabled={!queryState.query.trim() || queryState.isQuerying}
              className="p-2 !px-3"
              variant="primary"
              loadingText=""
            >
              {queryState.isQuerying ? (
                <LoadingDots size="sm" color="white" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </LoadingButton>
          </div>
        </div>
        
        <div className="flex justify-between items-center mt-2 text-sm text-gray-500">
          <span>Press Enter to send, Shift+Enter for new line</span>
          <span>{queryState.query.length}/{maxQueryLength}</span>
        </div>
      </form>

      {/* Current Query Error */}
      {queryState.error && (
        <div className="mb-6 p-4 border border-red-200 rounded-lg bg-red-50">
          <div className="flex items-center space-x-2 text-red-600">
            <MessageSquare className="w-5 h-5" />
            <span className="font-medium">Query Error</span>
          </div>
          <p className="mt-2 text-red-700">{queryState.error}</p>
        </div>
      )}

      {/* Current Query Result */}
      {queryState.result && (
        <div className="bg-white border rounded-lg shadow-sm">
          {/* Answer */}
          <div className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-medium text-gray-900 flex items-center">
                <BookOpen className="w-5 h-5 mr-2" />
                Answer
              </h3>
              <div className="flex items-center space-x-4">
                <span className="text-sm text-gray-500">
                  Confidence: {Math.round(queryState.result.confidence * 100)}%
                </span>
                <button
                  onClick={() => copyToClipboard(queryState.result!.answer)}
                  className="text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>
            </div>
            
            <div className="prose prose-sm max-w-none">
              <p className="text-gray-800 leading-relaxed whitespace-pre-wrap">
                {queryState.result.answer}
              </p>
            </div>

            {/* Model and Token Info */}
            <div className="mt-4 pt-4 border-t border-gray-100">
              <div className="flex items-center justify-between text-xs text-gray-500">
                <span>Model: {queryState.result.model}</span>
                <span>Tokens: {queryState.result.totalTokens}</span>
              </div>
            </div>
          </div>

          {/* Sources */}
          {showSources && queryState.result.sources.length > 0 && (
            <div className="border-t border-gray-100">
              <button
                onClick={() => setShowSourcesExpanded(!showSourcesExpanded)}
                className="w-full px-6 py-3 flex items-center justify-between text-left hover:bg-gray-50 transition-colors"
              >
                <span className="font-medium text-gray-900">
                  Sources ({queryState.result.sources.length})
                </span>
                {showSourcesExpanded ? (
                  <ChevronUp className="w-4 h-4 text-gray-500" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-gray-500" />
                )}
              </button>
              
              {showSourcesExpanded && (
                <div className="px-6 pb-6 space-y-3">
                  {queryState.result.sources.map((source, index) => (
                    <div key={source.id} className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium text-gray-900">
                          Source {index + 1}
                        </span>
                        <div className="flex items-center space-x-2">
                          <span className="text-xs text-gray-500">
                            Score: {Math.round(source.score * 100)}%
                          </span>
                          <button
                            onClick={() => copyToClipboard(source.content)}
                            className="text-gray-400 hover:text-gray-600 transition-colors"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      
                      <p className="text-sm text-gray-700 leading-relaxed">
                        {source.content}
                      </p>
                      
                      {source.metadata && (
                        <div className="mt-2 pt-2 border-t border-gray-200">
                          <div className="flex items-center justify-between text-xs text-gray-500">
                            {source.metadata.pageNumber && (
                              <span>Page {source.metadata.pageNumber}</span>
                            )}
                            <span>Words: {source.metadata.wordCount}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Query in Progress */}
      {queryState.isQuerying && (
        <div className="bg-white border rounded-lg shadow-sm p-6">
          <div className="flex items-center space-x-3">
            <LoadingDots size="md" color="primary" />
            <span className="text-gray-600">Searching knowledge base and generating answer...</span>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Compact query interface for sidebars or smaller spaces
 */
export function CompactQueryInterface({
  onQueryComplete,
  onQueryError,
  className = '',
}: Pick<QueryInterfaceProps, 'onQueryComplete' | 'onQueryError' | 'className'>) {
  const [query, setQuery] = useState('');
  const [isQuerying, setIsQuerying] = useState(false);

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!query.trim() || isQuerying) return;

    setIsQuerying(true);

    try {
      const response = await fetch('/api/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: query.trim(), topK: 5 }),
      });

      const result: QueryResponse = await response.json();

      if (!response.ok || !result.success || !result.data) {
        throw new Error(result.message || 'Query failed');
      }

      setQuery('');
      onQueryComplete?.(result.data);

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Query failed';
      onQueryError?.(errorMessage);
    } finally {
      setIsQuerying(false);
    }
  }, [query, isQuerying, onQueryComplete, onQueryError]);

  return (
    <form onSubmit={handleSubmit} className={`flex space-x-2 ${className}`}>
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Ask a question..."
        disabled={isQuerying}
        className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent disabled:bg-gray-100"
      />
      <LoadingButton
        type="submit"
        loading={isQuerying}
        disabled={!query.trim() || isQuerying}
        className="!px-3 !py-2 !text-sm"
        variant="primary"
      >
        <Send className="w-4 h-4" />
      </LoadingButton>
    </form>
  );
}