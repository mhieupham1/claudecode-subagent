import { NextApiRequest, NextApiResponse } from 'next';
import formidable from 'formidable';
import fs from 'fs';
import path from 'path';
import { UploadDocumentResponse } from '@/types';
import { validateFile, processDocument } from '@/lib/document-processor';

// Disable default body parser
export const config = {
  api: {
    bodyParser: false,
  },
};

/**
 * API endpoint for document upload
 * POST /api/documents/upload
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<UploadDocumentResponse>
) {
  if (req.method !== 'POST') {
    return res.status(405).json({
      success: false,
      message: 'Method not allowed. Use POST.',
    });
  }

  try {
    console.log('Processing document upload...');

    // Parse the multipart form data
    const form = formidable({
      maxFileSize: 10 * 1024 * 1024, // 10MB limit
      keepExtensions: true,
      multiples: false,
    });

    const [fields, files] = await form.parse(req);
    
    // Get the uploaded file
    const file = Array.isArray(files.file) ? files.file[0] : files.file;
    
    if (!file) {
      return res.status(400).json({
        success: false,
        message: 'No file uploaded',
      });
    }

    console.log(`Received file: ${file.originalFilename} (${file.mimetype}, ${file.size} bytes)`);

    // Read file buffer
    const fileBuffer = fs.readFileSync(file.filepath);
    const filename = file.originalFilename || 'unknown';
    const mimeType = file.mimetype || 'application/octet-stream';

    // Validate file
    const validation = validateFile(fileBuffer, filename, mimeType);
    if (!validation.isValid) {
      // Clean up temp file
      fs.unlinkSync(file.filepath);
      
      return res.status(400).json({
        success: false,
        message: validation.error || 'File validation failed',
      });
    }

    // Parse additional metadata from form fields
    const metadata: any = {};
    if (fields.title) {
      metadata.title = Array.isArray(fields.title) ? fields.title[0] : fields.title;
    }
    if (fields.author) {
      metadata.author = Array.isArray(fields.author) ? fields.author[0] : fields.author;
    }

    // Process the document
    const result = await processDocument(
      fileBuffer,
      filename,
      mimeType,
      {
        chunkSize: 1000,
        chunkOverlap: 200,
        embeddingProvider: 'openai',
        embeddingModel: 'text-embedding-3-small',
        indexName: process.env.PINECONE_INDEX_NAME || 'rag-documents',
      },
      metadata
    );

    // Clean up temp file
    fs.unlinkSync(file.filepath);

    if (!result.processing.success) {
      return res.status(500).json({
        success: false,
        message: 'Document processing failed',
        error: result.processing.error,
      });
    }

    console.log(`Successfully processed document: ${filename} (ID: ${result.document.id})`);

    return res.status(200).json({
      success: true,
      documentId: result.document.id,
      message: `Document "${filename}" uploaded and processed successfully. Generated ${result.processing.chunksCreated} chunks with embeddings.`,
    });

  } catch (error) {
    console.error('Document upload error:', error);
    
    return res.status(500).json({
      success: false,
      message: 'Internal server error during document upload',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
}

/**
 * Utility function to get file extension from filename
 */
function getFileExtension(filename: string): string {
  return path.extname(filename).toLowerCase();
}

/**
 * Utility function to determine MIME type from file extension
 */
function getMimeTypeFromExtension(extension: string): string {
  const mimeTypes: Record<string, string> = {
    '.pdf': 'application/pdf',
    '.txt': 'text/plain',
    '.md': 'text/markdown',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  };
  
  return mimeTypes[extension] || 'application/octet-stream';
}