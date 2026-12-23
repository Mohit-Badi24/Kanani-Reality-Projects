import mongoose from 'mongoose';
import { propertyCache } from '../utils/cache.js';
import { env } from './env.js';

let listenersRegistered = false;

export const connectDB = async () => {
  if (!listenersRegistered) {
    listenersRegistered = true;
    mongoose.connection.on('error', (err) => {
      console.error(`MongoDB runtime error: ${err.message}`);
    });
    mongoose.connection.on('disconnected', () => {
      console.warn('MongoDB disconnected.');
    });
    mongoose.connection.on('reconnected', () => {
      console.log('MongoDB reconnected.');
    });
  }

  try {
    const conn = await mongoose.connect(env.mongoUri, {
      maxPoolSize: 20,
      minPoolSize: 2,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
      waitQueueTimeoutMS: 5000,
    });
    console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
    return conn;
  } catch (error) {
    console.error(`MongoDB connection error: ${error.message}`);
    process.exit(1);
  }
};

export const closeDB = async () => {
  propertyCache.clear();
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close(false);
    console.log('MongoDB connection closed.');
  }
};
