# RAG Question-Answering System

A complete Next.js application implementing Retrieval-Augmented Generation (RAG) for document-based question answering. Upload your documents and ask questions using AI-powered search and response generation.

## Features

- **Document Upload**: Drag-and-drop interface supporting PDF, TXT, MD, and DOCX files
- **AI-Powered Processing**: Automatic text extraction, chunking, and embedding generation
- **Vector Search**: Pinecone-powered semantic search for relevant document chunks
- **Smart Reranking**: Cohere integration for improved result relevance
- **Conversational Interface**: Chat-like experience with query history
- **Real-time Processing**: Live progress indicators and status updates
- **Health Monitoring**: System status dashboard for all components
- **Responsive Design**: Mobile-friendly interface with Tailwind CSS

## Tech Stack

### Frontend
- **Next.js 14**: React framework with TypeScript
- **Tailwind CSS**: Utility-first CSS framework
- **Lucide React**: Modern icon library
- **React Hooks**: State management and side effects

### Backend & APIs
- **Next.js API Routes**: RESTful API endpoints
- **OpenAI API**: Embeddings and chat completion
- **Pinecone**: Vector database for similarity search
- **Cohere**: Result reranking for improved relevance
- **PDF-Parse**: PDF text extraction
- **Formidable**: File upload handling

### Infrastructure
- **TypeScript**: Type safety throughout the application
- **Redis** (optional): Caching layer
- **Node.js**: Server runtime

## Quick Start

### Prerequisites

1. **API Keys**: You'll need accounts and API keys for:
   - [OpenAI](https://platform.openai.com/) - For embeddings and chat
   - [Pinecone](https://www.pinecone.io/) - For vector storage
   - [Cohere](https://cohere.com/) - For reranking (optional)

2. **Node.js**: Version 18+ required

### Installation

1. **Clone the repository**:
   ```bash
   git clone <repository-url>
   cd nextjs-rag-system
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Set up environment variables**:
   ```bash
   cp .env.example .env.local
   ```
   
   Edit `.env.local` with your API keys:
   ```env
   OPENAI_API_KEY=your_openai_api_key_here
   PINECONE_API_KEY=your_pinecone_api_key_here
   PINECONE_ENVIRONMENT=your_pinecone_environment_here
   PINECONE_INDEX_NAME=rag-documents
   COHERE_API_KEY=your_cohere_api_key_here
   ```

4. **Set up Pinecone index**:
   - Create a new index in your Pinecone dashboard
   - Use dimension: `1536` (for OpenAI text-embedding-3-small)
   - Metric: `cosine`
   - Update `PINECONE_INDEX_NAME` in your `.env.local`

5. **Run the development server**:
   ```bash
   npm run dev
   ```

6. **Open your browser** and navigate to `http://localhost:3000`

## Usage

### 1. Upload Documents

- Click the "Upload Documents" tab
- Drag and drop files or click to browse
- Supported formats: PDF, TXT, MD, DOCX
- Maximum file size: 10MB
- Add optional metadata (title, author)

### 2. Ask Questions

- Switch to the "Ask Questions" tab
- Type your question in natural language
- View AI-generated answers with source citations
- Browse conversation history
- Copy answers or source content

### 3. Monitor System Health

- Check the health indicator in the header
- View detailed component status
- Refresh health status as needed

## Project Structure

```
/
├── components/           # React components
│   ├── DocumentUpload.tsx    # File upload interface
│   ├── QueryInterface.tsx    # Question/answer interface
│   └── LoadingSpinner.tsx    # Loading states
├── lib/                 # Core business logic
│   ├── openai.ts            # OpenAI integration
│   ├── pinecone.ts          # Pinecone vector database
│   ├── cohere.ts            # Cohere reranking
│   ├── embeddings.ts        # Embedding utilities
│   ├── document-processor.ts # Document processing pipeline
│   └── rag-pipeline.ts      # Complete RAG workflow
├── pages/               # Next.js pages and API routes
│   ├── api/
│   │   ├── documents/
│   │   │   ├── upload.ts    # Document upload endpoint
│   │   │   └── process.ts   # Processing status endpoint
│   │   ├── query/
│   │   │   └── index.ts     # Query execution endpoint
│   │   └── health.ts        # Health check endpoint
│   ├── _app.tsx             # App configuration
│   └── index.tsx            # Main application page
├── types/               # TypeScript type definitions
│   └── index.ts             # All type definitions
├── utils/               # Utility functions
│   ├── chunking.ts          # Text chunking strategies
│   └── text-processing.ts   # Text cleaning and analysis
└── styles/              # CSS styles
    └── globals.css          # Global styles and Tailwind
```

## API Endpoints

### POST `/api/documents/upload`
Upload and process documents
- **Body**: FormData with file and optional metadata
- **Response**: Upload status and document ID

### GET `/api/documents/process?documentId=xxx`
Get processing status for a document
- **Query**: Document ID
- **Response**: Processing progress and status

### POST `/api/query`
Execute RAG queries
- **Body**: Query text and optional parameters
- **Response**: AI-generated answer with sources

### GET `/api/health`
System health check
- **Response**: Component status and system metrics

## Configuration

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `OPENAI_API_KEY` | Yes | OpenAI API key for embeddings and chat |
| `PINECONE_API_KEY` | Yes | Pinecone API key for vector storage |
| `PINECONE_ENVIRONMENT` | Yes | Pinecone environment (e.g., 'us-east-1-aws') |
| `PINECONE_INDEX_NAME` | Yes | Name of your Pinecone index |
| `COHERE_API_KEY` | No | Cohere API key for reranking |
| `REDIS_URL` | No | Redis connection string for caching |

### Customization Options

You can customize the RAG pipeline by modifying:

- **Chunk size**: Adjust text chunking parameters in `utils/chunking.ts`
- **Embedding model**: Change OpenAI embedding model in API endpoints
- **Chat model**: Modify the ChatGPT model used for responses
- **Similarity threshold**: Adjust vector search sensitivity
- **Reranking**: Enable/disable Cohere reranking

## Development

### Running Tests
```bash
npm run test
```

### Type Checking
```bash
npm run type-check
```

### Building for Production
```bash
npm run build
npm start
```

### Linting
```bash
npm run lint
```

## Architecture

### RAG Pipeline Flow

1. **Document Upload**: User uploads files via web interface
2. **Text Extraction**: Extract text from various file formats
3. **Text Preprocessing**: Clean and normalize text content
4. **Chunking**: Split text into manageable, overlapping chunks
5. **Embedding Generation**: Create vector embeddings using OpenAI
6. **Vector Storage**: Store embeddings in Pinecone with metadata
7. **Query Processing**: Convert user questions to embeddings
8. **Similarity Search**: Find relevant chunks using vector similarity
9. **Reranking**: Improve relevance with Cohere (optional)
10. **Response Generation**: Generate answers using retrieved context

### Key Design Decisions

- **Modular Architecture**: Separate concerns with dedicated modules
- **Type Safety**: Comprehensive TypeScript coverage
- **Error Handling**: Robust error handling throughout the pipeline
- **Scalability**: Async processing and batching for large documents
- **User Experience**: Real-time feedback and progressive enhancement

## Troubleshooting

### Common Issues

1. **API Key Errors**
   - Verify all API keys are correctly set in `.env.local`
   - Check API key permissions and quotas

2. **Pinecone Connection Issues**
   - Ensure index exists with correct dimensions (1536)
   - Verify environment and index name are correct

3. **File Upload Failures**
   - Check file size limits (10MB default)
   - Ensure supported file formats (PDF, TXT, MD, DOCX)

4. **Slow Processing**
   - Large documents take time to process
   - Consider reducing chunk size for faster processing

### Performance Optimization

- **Caching**: Enable Redis for faster repeat queries
- **Batch Processing**: Process multiple documents in parallel
- **Chunk Size**: Optimize chunk size for your use case
- **Model Selection**: Choose appropriate embedding/chat models

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

This project is licensed under the MIT License. See LICENSE file for details.

## Support

For questions and support:
- Create an issue in the GitHub repository
- Check the troubleshooting section
- Review API documentation for external services

## Roadmap

Future enhancements planned:
- [ ] Multi-language support
- [ ] Advanced chunking strategies
- [ ] Document management interface
- [ ] Batch query processing
- [ ] Analytics and usage tracking
- [ ] Integration with more vector databases
- [ ] Custom model fine-tuning support