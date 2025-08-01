import React, { useCallback, useState } from 'react';
import { FileUploadState, UploadDocumentResponse } from '@/types';
import { LoadingButton, LoadingSpinner } from './LoadingSpinner';
import { Upload, File, X, CheckCircle, AlertCircle } from 'lucide-react';

interface DocumentUploadProps {
  onUploadComplete?: (response: UploadDocumentResponse) => void;
  onUploadError?: (error: string) => void;
  maxFileSize?: number; // in bytes
  acceptedFileTypes?: string[];
  className?: string;
}

/**
 * Document upload component with drag-and-drop support
 */
export default function DocumentUpload({
  onUploadComplete,
  onUploadError,
  maxFileSize = 10 * 1024 * 1024, // 10MB default
  acceptedFileTypes = ['.pdf', '.txt', '.md', '.docx'],
  className = '',
}: DocumentUploadProps) {
  const [uploadState, setUploadState] = useState<FileUploadState>({
    file: null,
    uploading: false,
    processing: false,
    progress: 0,
    error: null,
    success: false,
  });

  const [isDragOver, setIsDragOver] = useState(false);
  const [additionalMetadata, setAdditionalMetadata] = useState({
    title: '',
    author: '',
  });

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Handle file validation
  const validateFile = useCallback((file: File): string | null => {
    // Check file size
    if (file.size > maxFileSize) {
      return `File size (${Math.round(file.size / 1024 / 1024)}MB) exceeds maximum allowed size (${Math.round(maxFileSize / 1024 / 1024)}MB)`;
    }

    // Check file type
    const fileExtension = '.' + file.name.split('.').pop()?.toLowerCase();
    if (!acceptedFileTypes.includes(fileExtension)) {
      return `File type ${fileExtension} is not supported. Accepted types: ${acceptedFileTypes.join(', ')}`;
    }

    return null;
  }, [maxFileSize, acceptedFileTypes]);

  // Handle file selection
  const handleFileSelect = useCallback((file: File) => {
    const error = validateFile(file);
    if (error) {
      setUploadState(prev => ({
        ...prev,
        error,
        file: null,
        success: false,
      }));
      return;
    }

    setUploadState(prev => ({
      ...prev,
      file,
      error: null,
      success: false,
      uploading: false,
      processing: false,
      progress: 0,
    }));

    // Pre-fill title if not already set
    if (!additionalMetadata.title) {
      const fileName = file.name.replace(/\.[^/.]+$/, ''); // Remove extension
      setAdditionalMetadata(prev => ({
        ...prev,
        title: fileName,
      }));
    }
  }, [validateFile, additionalMetadata.title]);

  // Handle drag events
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);

    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      handleFileSelect(files[0]);
    }
  }, [handleFileSelect]);

  // Handle file input change
  const handleFileInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      handleFileSelect(files[0]);
    }
  }, [handleFileSelect]);

  // Handle file upload
  const handleUpload = useCallback(async () => {
    if (!uploadState.file) return;

    setUploadState(prev => ({
      ...prev,
      uploading: true,
      processing: false,
      progress: 0,
      error: null,
      success: false,
    }));

    try {
      const formData = new FormData();
      formData.append('file', uploadState.file);
      
      if (additionalMetadata.title) {
        formData.append('title', additionalMetadata.title);
      }
      if (additionalMetadata.author) {
        formData.append('author', additionalMetadata.author);
      }

      // Upload file
      setUploadState(prev => ({ ...prev, progress: 20 }));

      const response = await fetch('/api/documents/upload', {
        method: 'POST',
        body: formData,
      });

      const result: UploadDocumentResponse = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Upload failed');
      }

      setUploadState(prev => ({
        ...prev,
        uploading: false,
        processing: true,
        progress: 100,
        success: true,
      }));

      onUploadComplete?.(result);

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Upload failed';
      
      setUploadState(prev => ({
        ...prev,
        uploading: false,
        processing: false,
        progress: 0,
        error: errorMessage,
        success: false,
      }));

      onUploadError?.(errorMessage);
    }
  }, [uploadState.file, additionalMetadata, onUploadComplete, onUploadError]);

  // Reset upload state
  const handleReset = useCallback(() => {
    setUploadState({
      file: null,
      uploading: false,
      processing: false,
      progress: 0,
      error: null,
      success: false,
    });
    setAdditionalMetadata({ title: '', author: '' });
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className={`w-full max-w-2xl mx-auto ${className}`}>
      {/* Upload Area */}
      <div
        className={`
          relative border-2 border-dashed rounded-lg p-8 text-center transition-colors duration-200
          ${isDragOver 
            ? 'border-primary-400 bg-primary-50' 
            : uploadState.error 
            ? 'border-red-300 bg-red-50' 
            : uploadState.success 
            ? 'border-green-300 bg-green-50' 
            : 'border-gray-300 hover:border-gray-400'
          }
        `}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {uploadState.uploading || uploadState.processing ? (
          <div className="space-y-4">
            <LoadingSpinner
              size="lg"
              message={
                uploadState.uploading 
                  ? 'Uploading document...' 
                  : 'Processing and generating embeddings...'
              }
              progress={uploadState.progress}
            />
          </div>
        ) : uploadState.file ? (
          <div className="space-y-4">
            <div className="flex items-center justify-center space-x-3">
              <File className="w-8 h-8 text-primary-600" />
              <div className="text-left">
                <p className="font-medium text-gray-900">{uploadState.file.name}</p>
                <p className="text-sm text-gray-500">{formatFileSize(uploadState.file.size)}</p>
              </div>
              <button
                onClick={handleReset}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {uploadState.success && (
              <div className="flex items-center justify-center space-x-2 text-green-600">
                <CheckCircle className="w-5 h-5" />
                <span className="text-sm font-medium">Document uploaded and processed successfully!</span>
              </div>
            )}

            {uploadState.error && (
              <div className="flex items-center justify-center space-x-2 text-red-600">
                <AlertCircle className="w-5 h-5" />
                <span className="text-sm">{uploadState.error}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <Upload className="w-12 h-12 text-gray-400 mx-auto" />
            <div>
              <p className="text-lg font-medium text-gray-900">
                Drag and drop your document here
              </p>
              <p className="text-sm text-gray-500">
                or click to browse files
              </p>
            </div>
            <div className="text-xs text-gray-400">
              <p>Supported formats: {acceptedFileTypes.join(', ')}</p>
              <p>Maximum file size: {Math.round(maxFileSize / 1024 / 1024)}MB</p>
            </div>
          </div>
        )}

        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept={acceptedFileTypes.join(',')}
          onChange={handleFileInputChange}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          disabled={uploadState.uploading || uploadState.processing}
        />
      </div>

      {/* Metadata Form */}
      {uploadState.file && !uploadState.success && (
        <div className="mt-6 space-y-4">
          <h3 className="text-lg font-medium text-gray-900">Document Information</h3>
          
          <div>
            <label htmlFor="title" className="block text-sm font-medium text-gray-700">
              Title (optional)
            </label>
            <input
              type="text"
              id="title"
              value={additionalMetadata.title}
              onChange={(e) => setAdditionalMetadata(prev => ({ ...prev, title: e.target.value }))}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500"
              placeholder="Document title"
            />
          </div>

          <div>
            <label htmlFor="author" className="block text-sm font-medium text-gray-700">
              Author (optional)
            </label>
            <input
              type="text"
              id="author"
              value={additionalMetadata.author}
              onChange={(e) => setAdditionalMetadata(prev => ({ ...prev, author: e.target.value }))}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500"
              placeholder="Document author"
            />
          </div>
        </div>
      )}

      {/* Action Buttons */}
      {uploadState.file && !uploadState.success && (
        <div className="mt-6 flex space-x-4">
          <LoadingButton
            onClick={handleUpload}
            loading={uploadState.uploading || uploadState.processing}
            loadingText={uploadState.uploading ? 'Uploading...' : 'Processing...'}
            className="flex-1"
            variant="primary"
          >
            Upload Document
          </LoadingButton>
          
          <button
            onClick={handleReset}
            disabled={uploadState.uploading || uploadState.processing}
            className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Success Actions */}
      {uploadState.success && (
        <div className="mt-6">
          <button
            onClick={handleReset}
            className="w-full px-4 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 transition-colors"
          >
            Upload Another Document
          </button>
        </div>
      )}
    </div>
  );
}