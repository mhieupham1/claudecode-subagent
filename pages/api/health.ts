import { NextApiRequest, NextApiResponse } from 'next';
import { getRAGHealthStatus } from '@/lib/rag-pipeline';

/**
 * API endpoint for health check
 * GET /api/health
 */

interface HealthResponse {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: string;
  uptime: number;
  version: string;
  environment: string;
  components: {
    openai: boolean;
    pinecone: boolean;
    cohere: boolean;
  };
  system: {
    memory: {
      used: number;
      free: number;
      total: number;
    };
    nodejs: {
      version: string;
      uptime: number;
    };
  };
  message: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<HealthResponse>
) {
  if (req.method !== 'GET') {
    return res.status(405).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      version: process.env.npm_package_version || '1.0.0',
      environment: process.env.NODE_ENV || 'development',
      components: {
        openai: false,
        pinecone: false,
        cohere: false,
      },
      system: {
        memory: { used: 0, free: 0, total: 0 },
        nodejs: { version: process.version, uptime: process.uptime() },
      },
      message: 'Method not allowed. Use GET.',
    });
  }

  try {
    console.log('Running health check...');

    // Get RAG pipeline health
    const ragHealth = await getRAGHealthStatus();

    // Get system information
    const memUsage = process.memoryUsage();
    const systemInfo = {
      memory: {
        used: Math.round(memUsage.heapUsed / 1024 / 1024), // MB
        free: Math.round((memUsage.heapTotal - memUsage.heapUsed) / 1024 / 1024), // MB
        total: Math.round(memUsage.heapTotal / 1024 / 1024), // MB
      },
      nodejs: {
        version: process.version,
        uptime: Math.round(process.uptime()),
      },
    };

    // Check environment variables
    const requiredEnvVars = [
      'OPENAI_API_KEY',
      'PINECONE_API_KEY',
      'COHERE_API_KEY',
    ];

    const missingEnvVars = requiredEnvVars.filter(envVar => !process.env[envVar]);
    
    let finalStatus = ragHealth.status;
    let finalMessage = ragHealth.message;

    if (missingEnvVars.length > 0) {
      finalStatus = 'unhealthy';
      finalMessage += ` Missing environment variables: ${missingEnvVars.join(', ')}`;
    }

    const healthResponse: HealthResponse = {
      status: finalStatus,
      timestamp: new Date().toISOString(),
      uptime: Math.round(process.uptime()),
      version: process.env.npm_package_version || '1.0.0',
      environment: process.env.NODE_ENV || 'development',
      components: ragHealth.components,
      system: systemInfo,
      message: finalMessage,
    };

    console.log(`Health check completed: ${finalStatus}`);

    // Set appropriate HTTP status code
    const httpStatus = finalStatus === 'healthy' ? 200 : finalStatus === 'degraded' ? 200 : 503;

    return res.status(httpStatus).json(healthResponse);

  } catch (error) {
    console.error('Health check error:', error);

    const errorResponse: HealthResponse = {
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      uptime: Math.round(process.uptime()),
      version: process.env.npm_package_version || '1.0.0',
      environment: process.env.NODE_ENV || 'development',
      components: {
        openai: false,
        pinecone: false,
        cohere: false,
      },
      system: {
        memory: { used: 0, free: 0, total: 0 },
        nodejs: { version: process.version, uptime: process.uptime() },
      },
      message: `Health check failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
    };

    return res.status(503).json(errorResponse);
  }
}

/**
 * Utility function to check if a service is reachable
 */
async function checkServiceHealth(
  serviceName: string,
  healthCheckFn: () => Promise<boolean>
): Promise<{ name: string; healthy: boolean; responseTime?: number }> {
  const startTime = Date.now();
  
  try {
    const healthy = await Promise.race([
      healthCheckFn(),
      new Promise<boolean>((_, reject) => 
        setTimeout(() => reject(new Error('Timeout')), 5000)
      )
    ]);
    
    const responseTime = Date.now() - startTime;
    
    return {
      name: serviceName,
      healthy,
      responseTime,
    };
  } catch (error) {
    const responseTime = Date.now() - startTime;
    
    console.warn(`${serviceName} health check failed:`, error);
    
    return {
      name: serviceName,
      healthy: false,
      responseTime,
    };
  }
}

/**
 * Get detailed system metrics
 */
function getSystemMetrics() {
  const memUsage = process.memoryUsage();
  
  return {
    memory: {
      rss: Math.round(memUsage.rss / 1024 / 1024), // Resident Set Size in MB
      heapTotal: Math.round(memUsage.heapTotal / 1024 / 1024), // MB
      heapUsed: Math.round(memUsage.heapUsed / 1024 / 1024), // MB
      external: Math.round(memUsage.external / 1024 / 1024), // MB
      arrayBuffers: memUsage.arrayBuffers ? Math.round(memUsage.arrayBuffers / 1024 / 1024) : 0, // MB
    },
    process: {
      pid: process.pid,
      uptime: Math.round(process.uptime()),
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
    },
    timestamps: {
      started: new Date(Date.now() - process.uptime() * 1000).toISOString(),
      current: new Date().toISOString(),
    },
  };
}