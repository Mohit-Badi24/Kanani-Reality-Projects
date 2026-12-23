import app from './app.js';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { logger } from './utils/logger.js';

let server;

/**
 * Bootstrap Server with Database Connection
 */
const startServer = async () => {
  try {
    logger.info('Initializing StockFlow Backend Server...');

    // 1. Establish MongoDB Connection first
    try {
      await connectDB();
    } catch (dbError) {
      if (env.NODE_ENV === 'development') {
        logger.warn('⚠️  Could not connect to MongoDB on startup. Starting Express server in degraded state for local development...');
        logger.warn('   Ensure MongoDB is running (e.g. "mongod --replSet rs0" or via Docker) to execute database queries.');
      } else {
        logger.error('Fatal: Cannot start production server without database connection.');
        process.exit(1);
      }
    }

    // 2. Start Express Listener
    server = app.listen(env.PORT, () => {
      logger.info(`🚀 StockFlow Server running in [${env.NODE_ENV}] mode on http://localhost:${env.PORT}`);
      logger.info(`🩺 Health check endpoint: http://localhost:${env.PORT}/api/health`);
    });

  } catch (error) {
    logger.error('Failed to initialize server:', error);
    process.exit(1);
  }
};

/**
 * Graceful Process Shutdown Handler
 */
const gracefulShutdown = async (signal) => {
  logger.info(`Received ${signal}. Gracefully terminating StockFlow server...`);

  if (server) {
    server.close(async () => {
      logger.info('HTTP server closed.');
      await disconnectDB();
      process.exit(0);
    });
  } else {
    await disconnectDB();
    process.exit(0);
  }

  // Force exit after 10s if connections refuse to terminate
  setTimeout(() => {
    logger.error('Forced shutdown due to timed-out connections.');
    process.exit(1);
  }, 10000);
};

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Promise Rejection:', reason);
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', error);
  process.exit(1);
});

startServer();
