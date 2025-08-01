import React, { useState, useCallback } from 'react';
import Head from 'next/head';
import DocumentUpload from '@/components/DocumentUpload';
import QueryInterface from '@/components/QueryInterface';
import LoadingSpinner from '@/components/LoadingSpinner';
import { UploadDocumentResponse, RAGResponse } from '@/types';
import { 
  BookOpen, 
  Upload, 
  MessageSquare, 
  Brain, 
  Zap, 
  Shield, 
  Github,
  ExternalLink,
  CheckCircle,
  AlertCircle
} from 'lucide-react';

interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  components: {
    openai: boolean;
    pinecone: boolean;
    cohere: boolean;
  };
  message: string;
}

export default function Home() {
  const [activeTab, setActiveTab] = useState<'upload' | 'query'>('upload');
  const [uploadedDocuments, setUploadedDocuments] = useState<string[]>([]);
  const [healthStatus, setHealthStatus] = useState<HealthStatus | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);

  // Handle successful document upload
  const handleUploadComplete = useCallback((response: UploadDocumentResponse) => {
    if (response.success && response.documentId) {
      setUploadedDocuments(prev => [...prev, response.documentId!]);
      // Switch to query tab after successful upload
      setActiveTab('query');
    }
  }, []);

  // Handle upload error
  const handleUploadError = useCallback((error: string) => {
    console.error('Upload error:', error);
  }, []);

  // Handle query completion
  const handleQueryComplete = useCallback((response: RAGResponse) => {
    console.log('Query completed:', response);
  }, []);

  // Handle query error
  const handleQueryError = useCallback((error: string) => {
    console.error('Query error:', error);
  }, []);

  // Check system health
  const checkHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const response = await fetch('/api/health');
      const health: HealthStatus = await response.json();
      setHealthStatus(health);
    } catch (error) {
      console.error('Health check failed:', error);
      setHealthStatus({
        status: 'unhealthy',
        components: { openai: false, pinecone: false, cohere: false },
        message: 'Failed to check system health'
      });
    } finally {
      setHealthLoading(false);
    }
  }, []);

  // Load health status on mount
  React.useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  return (
    <>
      <Head>
        <title>RAG Question-Answering System | AI-Powered Document Search</title>
        <meta name="description" content="Upload your documents and ask questions using our advanced RAG (Retrieval-Augmented Generation) system powered by OpenAI, Pinecone, and Cohere." />
      </Head>

      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-blue-50">
        {/* Header */}
        <header className="bg-white shadow-sm border-b">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between h-16">
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-primary-600 rounded-lg">
                  <Brain className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h1 className="text-xl font-bold text-gray-900">RAG System</h1>
                  <p className="text-sm text-gray-500">AI-Powered Document Q&A</p>
                </div>
              </div>

              {/* Health Status */}
              <div className="flex items-center space-x-4">
                {healthLoading ? (
                  <LoadingSpinner size="sm" />
                ) : healthStatus ? (
                  <div className="flex items-center space-x-2">
                    {healthStatus.status === 'healthy' ? (
                      <CheckCircle className="w-4 h-4 text-green-500" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-yellow-500" />
                    )}
                    <span className={`text-sm font-medium ${
                      healthStatus.status === 'healthy' ? 'text-green-600' : 'text-yellow-600'
                    }`}>
                      {healthStatus.status === 'healthy' ? 'System Healthy' : 'System Degraded'}
                    </span>
                    <button
                      onClick={checkHealth}
                      className="text-gray-400 hover:text-gray-600 transition-colors"
                      title="Refresh health status"
                    >
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                ) : null}

                <a
                  href="https://github.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <Github className="w-5 h-5" />
                </a>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* Hero Section */}
          <div className="text-center mb-12">
            <h2 className="text-4xl font-bold text-gray-900 mb-4">
              Ask Questions About Your Documents
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto mb-8">
              Upload your documents and get AI-powered answers using advanced retrieval-augmented generation. 
              Powered by OpenAI, Pinecone, and Cohere for the most accurate responses.
            </p>

            {/* Feature highlights */}
            <div className="grid md:grid-cols-3 gap-6 mb-8">
              <div className="flex items-center justify-center space-x-3 p-4 bg-white rounded-lg shadow-sm">
                <Zap className="w-6 h-6 text-yellow-500" />
                <span className="font-medium text-gray-900">Lightning Fast</span>
              </div>
              <div className="flex items-center justify-center space-x-3 p-4 bg-white rounded-lg shadow-sm">
                <Shield className="w-6 h-6 text-green-500" />
                <span className="font-medium text-gray-900">Secure & Private</span>
              </div>
              <div className="flex items-center justify-center space-x-3 p-4 bg-white rounded-lg shadow-sm">
                <Brain className="w-6 h-6 text-blue-500" />
                <span className="font-medium text-gray-900">AI-Powered</span>
              </div>
            </div>
          </div>

          {/* Tab Navigation */}
          <div className="mb-8">
            <div className="flex space-x-1 p-1 bg-white rounded-lg shadow-sm max-w-md mx-auto">
              <button
                onClick={() => setActiveTab('upload')}
                className={`flex-1 flex items-center justify-center space-x-2 px-4 py-2 rounded-md font-medium transition-colors ${
                  activeTab === 'upload'
                    ? 'bg-primary-600 text-white'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                }`}
              >
                <Upload className="w-4 h-4" />
                <span>Upload Documents</span>
              </button>
              <button
                onClick={() => setActiveTab('query')}
                className={`flex-1 flex items-center justify-center space-x-2 px-4 py-2 rounded-md font-medium transition-colors ${
                  activeTab === 'query'
                    ? 'bg-primary-600 text-white'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                }`}
              >
                <MessageSquare className="w-4 h-4" />
                <span>Ask Questions</span>
              </button>
            </div>
          </div>

          {/* Content */}
          <div className="bg-white rounded-lg shadow-sm p-8">
            {activeTab === 'upload' ? (
              <div>
                <div className="text-center mb-8">
                  <Upload className="w-12 h-12 text-primary-600 mx-auto mb-4" />
                  <h3 className="text-2xl font-bold text-gray-900 mb-2">
                    Upload Your Documents
                  </h3>
                  <p className="text-gray-600">
                    Drag and drop your PDF, TXT, or Markdown files to get started
                  </p>
                </div>

                <DocumentUpload
                  onUploadComplete={handleUploadComplete}
                  onUploadError={handleUploadError}
                  maxFileSize={10 * 1024 * 1024} // 10MB
                  acceptedFileTypes={['.pdf', '.txt', '.md']}
                />

                {uploadedDocuments.length > 0 && (
                  <div className="mt-8 p-4 bg-green-50 border border-green-200 rounded-lg">
                    <div className="flex items-center space-x-2 text-green-800">
                      <CheckCircle className="w-5 h-5" />
                      <span className="font-medium">
                        {uploadedDocuments.length} document{uploadedDocuments.length === 1 ? '' : 's'} uploaded successfully!
                      </span>
                    </div>
                    <p className="text-green-700 text-sm mt-1">
                      Your documents have been processed and are ready for questions. 
                      Switch to the "Ask Questions" tab to start querying.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div>
                <div className="text-center mb-8">
                  <MessageSquare className="w-12 h-12 text-primary-600 mx-auto mb-4" />
                  <h3 className="text-2xl font-bold text-gray-900 mb-2">
                    Ask Questions
                  </h3>
                  <p className="text-gray-600">
                    Query your uploaded documents using natural language
                  </p>
                </div>

                {uploadedDocuments.length === 0 ? (
                  <div className="text-center py-12">
                    <BookOpen className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                    <h4 className="text-lg font-medium text-gray-900 mb-2">
                      No Documents Uploaded
                    </h4>
                    <p className="text-gray-600 mb-6">
                      Upload some documents first to start asking questions
                    </p>
                    <button
                      onClick={() => setActiveTab('upload')}
                      className="inline-flex items-center space-x-2 px-4 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700 transition-colors"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Upload Documents</span>
                    </button>
                  </div>
                ) : (
                  <QueryInterface
                    onQueryComplete={handleQueryComplete}
                    onQueryError={handleQueryError}
                    placeholder="What would you like to know about your documents?"
                    maxQueryLength={1000}
                    showHistory={true}
                    showSources={true}
                  />
                )}
              </div>
            )}
          </div>

          {/* System Status */}
          {healthStatus && (
            <div className="mt-8 bg-white rounded-lg shadow-sm p-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">System Status</h3>
              <div className="grid md:grid-cols-3 gap-4">
                <div className="flex items-center space-x-3">
                  <div className={`w-3 h-3 rounded-full ${healthStatus.components.openai ? 'bg-green-500' : 'bg-red-500'}`} />
                  <span className="text-sm text-gray-700">OpenAI (Embeddings & Chat)</span>
                </div>
                <div className="flex items-center space-x-3">
                  <div className={`w-3 h-3 rounded-full ${healthStatus.components.pinecone ? 'bg-green-500' : 'bg-red-500'}`} />
                  <span className="text-sm text-gray-700">Pinecone (Vector Search)</span>
                </div>
                <div className="flex items-center space-x-3">
                  <div className={`w-3 h-3 rounded-full ${healthStatus.components.cohere ? 'bg-green-500' : 'bg-red-500'}`} />
                  <span className="text-sm text-gray-700">Cohere (Reranking)</span>
                </div>
              </div>
              <p className="text-sm text-gray-600 mt-4">{healthStatus.message}</p>
            </div>
          )}
        </main>

        {/* Footer */}
        <footer className="bg-white border-t mt-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <div className="text-center text-gray-600">
              <p className="mb-2">
                Built with Next.js, OpenAI, Pinecone, and Cohere
              </p>
              <p className="text-sm">
                Retrieval-Augmented Generation (RAG) System for Document Q&A
              </p>
            </div>
          </div>
        </footer>
      </div>
    </>
  );
}