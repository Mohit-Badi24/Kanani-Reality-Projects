import mongoose from 'mongoose';
import { ApiError } from './ApiError.js';
import { logger } from './logger.js';

/**
 * Executes an operations callback within an ACID MongoDB Transaction using withTransaction().
 *
 * NOTE: MongoDB Multi-Document Transactions strictly require a replica-set topology
 * (e.g. 'mongod --replSet rs0' or MongoDB Atlas).
 * If transactions are unavailable, this will fail explicitly rather than silently
 * executing partial non-atomic mutations outside a transaction.
 *
 * @param {Function} callback - async (session) => result
 * @returns {Promise<any>}
 */
export const runInTransaction = async (callback) => {
  let session;
  try {
    session = await mongoose.startSession();
  } catch (err) {
    logger.error('Failed to start MongoDB transaction session:', err);
    throw ApiError.internal(
      'Database transaction session could not be initialized. Ensure MongoDB replica set is running.'
    );
  }

  try {
    return await session.withTransaction(
      async () => {
        return await callback(session);
      },
      {
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' },
        readPreference: 'primary',
      }
    );
  } catch (error) {
    if (
      error.message &&
      (error.message.includes('Transactions are not supported') ||
        error.message.includes('Transaction numbers are only allowed on a replica set'))
    ) {
      logger.error('MongoDB transactions unavailable (standalone instance detected):', error.message);
      throw ApiError.internal(
        'MongoDB transactions require a replica set cluster (mongod --replSet rs0). Standalone instances do not support ACID transactions.'
      );
    }
    throw error;
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};
