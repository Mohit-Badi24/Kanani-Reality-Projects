import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

/**
 * MongoDB Connection Options
 * Configured for connection pooling, timeouts, and replica-set transaction support.
 */
const mongooseOptions = {
  dbName: env.MONGODB_DB_NAME,
  maxPoolSize: 20, // Maintain up to 20 socket connections for concurrent requests
  minPoolSize: 5,  // Maintain minimum 5 warm connections
  serverSelectionTimeoutMS: 5000, // Timeout after 5s instead of hanging on connection drop
  socketTimeoutMS: 45000, // Close sockets after 45s of inactivity
  autoIndex: env.NODE_ENV !== 'production', // Build indexes in dev; disable in production for performance
};

let isConnected = false;

/**
 * Connect to MongoDB Cluster
 * Supports Standalone or Replica-Set (required for ACID Multi-Document Transactions)
 */
export const connectDB = async () => {
  if (isConnected) {
    logger.info('Using existing MongoDB connection');
    return mongoose.connection;
  }

  try {
    mongoose.connection.on('connected', () => {
      logger.info('MongoDB connection established successfully');
      isConnected = true;
    });

    mongoose.connection.on('error', (err) => {
      logger.error('MongoDB runtime connection error:', err);
    });

    mongoose.connection.on('disconnected', () => {
      logger.warn('MongoDB connection lost. Attempting reconnection...');
      isConnected = false;
    });

    const conn = await mongoose.connect(env.MONGODB_URI, mongooseOptions);

    // Verify if connected database is a replica set (prerequisite for ACID transactions)
    try {
      const adminDb = conn.connection.db.admin();
      const status = await adminDb.command({ replSetGetStatus: 1 });
      logger.info(`MongoDB Replica Set detected: ${status.set} (${status.members?.length || 1} members). ACID transactions enabled.`);
    } catch {
      logger.warn('MongoDB is running in standalone mode (no replica set detected). Single-operation atomic updates will work, but multi-document session transactions require a replica set (--replSet rs0).');
    }

    return conn;
  } catch (error) {
    logger.error(`Critical MongoDB connection failure: ${error.message}`);
    throw error;
  }
};

/**
 * Graceful Database Disconnection
 */
export const disconnectDB = async () => {
  if (isConnected) {
    await mongoose.connection.close();
    isConnected = false;
    logger.info('MongoDB connection closed gracefully');
  }
};
