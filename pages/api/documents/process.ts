import { NextApiRequest, NextApiResponse } from 'next';
import { ProcessDocumentRequest, ProcessDocumentResponse } from '@/types';
import { processDocumentChunks, getProcessingStatus, updateProcessingStatus } from '@/lib/document-processor';

/**
 * API endpoint for processing already uploaded documents
 * POST /api/documents/process
 * GET /api/documents/process?documentId=xxx (get processing status)
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ProcessDocumentResponse | { status: any }>
) {
  if (req.method === 'GET') {
    return handleGetProcessingStatus(req, res);
  }
  
  if (req.method !== 'POST') {
    return res.status(405).json({
      success: false,
      chunksCreated: 0,
      embeddingsGenerated: 0,
      message: 'Method not allowed. Use POST or GET.',
    });
  }

  try {
    const { documentId, chunkSize, overlap }: ProcessDocumentRequest = req.body;

    if (!documentId) {
      return res.status(400).json({
        success: false,
        chunksCreated: 0,
        embeddingsGenerated: 0,
        message: 'Document ID is required',
      });
    }

    console.log(`Processing document chunks for ID: ${documentId}`);

    // Update processing status
    updateProcessingStatus(documentId, {
      status: 'processing',
      progress: 0,
      startedAt: new Date(),
    });

    // In a real application, you would retrieve the document from a database
    // For now, we'll return an error since we don't have persistent storage
    return res.status(501).json({
      success: false,
      chunksCreated: 0,
      embeddingsGenerated: 0,
      message: 'Document reprocessing not implemented yet. Documents are processed automatically during upload.',
      error: 'This endpoint requires a database to store document metadata',
    });

    // TODO: Implement document retrieval and reprocessing
    // const document = await getDocumentById(documentId);
    // 
    // if (!document) {
    //   return res.status(404).json({
    //     success: false,
    //     chunksCreated: 0,
    //     embeddingsGenerated: 0,
    //     message: 'Document not found',
    //   });
    // }
    //
    // const result = await processDocumentChunks(document, {
    //   chunkSize: chunkSize || 1000,
    //   chunkOverlap: overlap || 200,
    //   embeddingProvider: 'openai',
    //   embeddingModel: 'text-embedding-3-small',
    //   indexName: process.env.PINECONE_INDEX_NAME || 'rag-documents',
    // });
    //
    // updateProcessingStatus(documentId, {
    //   status: result.success ? 'completed' : 'error',
    //   progress: 100,
    //   chunksTotal: result.chunksCreated,
    //   chunksProcessed: result.chunksCreated,
    //   embeddingsGenerated: result.embeddingsGenerated,
    //   completedAt: new Date(),
    //   error: result.error,
    // });
    //
    // return res.status(200).json(result);

  } catch (error) {
    console.error('Document processing error:', error);
    
    const { documentId } = req.body;
    if (documentId) {
      updateProcessingStatus(documentId, {
        status: 'error',
        progress: 0,
        error: error instanceof Error ? error.message : 'Unknown error',
        completedAt: new Date(),
      });
    }
    
    return res.status(500).json({
      success: false,
      chunksCreated: 0,
      embeddingsGenerated: 0,
      message: 'Internal server error during document processing',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
}

/**
 * Handle GET request to retrieve processing status
 */
async function handleGetProcessingStatus(
  req: NextApiRequest,
  res: NextApiResponse<{ status: any }>
) {
  try {
    const { documentId } = req.query;

    if (!documentId || typeof documentId !== 'string') {
      return res.status(400).json({
        status: {
          error: 'Document ID is required',
        },
      });
    }

    const status = getProcessingStatus(documentId);
    
    if (!status) {
      return res.status(404).json({
        status: {
          error: 'Processing status not found',
        },
      });
    }

    return res.status(200).json({ status });

  } catch (error) {
    console.error('Get processing status error:', error);
    
    return res.status(500).json({
      status: {
        error: error instanceof Error ? error.message : 'Unknown error',
      },
    });
  }
}

/**
 * Utility function to validate processing parameters
 */
function validateProcessingParams(params: ProcessDocumentRequest): {
  isValid: boolean;
  error?: string;
} {
  if (!params.documentId) {
    return { isValid: false, error: 'Document ID is required' };
  }

  if (params.chunkSize && (params.chunkSize < 100 || params.chunkSize > 5000)) {
    return { isValid: false, error: 'Chunk size must be between 100 and 5000 characters' };
  }

  if (params.overlap && (params.overlap < 0 || params.overlap >= (params.chunkSize || 1000))) {
    return { isValid: false, error: 'Overlap must be non-negative and less than chunk size' };
  }

  return { isValid: true };
}