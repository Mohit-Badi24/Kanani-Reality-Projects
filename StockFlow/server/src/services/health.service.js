import mongoose from 'mongoose';

/**
 * Health Check Business Logic Service
 */
export const getSystemHealth = async () => {
  const dbStates = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };

  const dbStateCode = mongoose.connection.readyState;
  const isDbHealthy = dbStateCode === 1;

  return {
    status: isDbHealthy ? 'healthy' : 'degraded',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    service: 'StockFlow Backend API',
    version: '1.0.0',
    database: {
      status: dbStates[dbStateCode] || 'unknown',
      connected: isDbHealthy,
      databaseName: mongoose.connection.name || 'stockflow',
    },
    system: {
      nodeVersion: process.version,
      platform: process.platform,
      memoryUsageMB: {
        rss: Math.round(process.memoryUsage().rss / 1024 / 1024),
        heapUsed: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
      },
    },
  };
};
