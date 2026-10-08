/**
 * MongoDB Connection Manager.
 *
 * Implements:
 * - Safe connection and disconnection using Mongoose
 * - Connection status checking
 * - Strict timeout handling
 * - Zero credentials leakage in error messages or logs
 */

import mongoose from 'mongoose';
import { config } from '../config/index.js';

export class DatabaseError extends Error {
  public readonly errorCode: string;

  constructor(
    public readonly code: 'DB_UNAVAILABLE' | 'DB_ERROR',
    message: string,
    public readonly statusCode: number = 503
  ) {
    super(message);
    this.name = 'DatabaseError';
    this.errorCode = code;
  }
}

let isConnecting = false;

/**
 * Connect to MongoDB with timeout.
 */
export async function connectDB(): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }

  if (isConnecting) {
    // Wait until existing connection attempt resolves
    await new Promise((resolve) => setTimeout(resolve, 200));
    if (isDBConnected()) {
      return mongoose;
    }
  }

  isConnecting = true;

  try {
    const conn = await mongoose.connect(config.mongodbUri, {
      serverSelectionTimeoutMS: config.mongodbTimeoutMs,
      connectTimeoutMS: config.mongodbTimeoutMs,
    });
    isConnecting = false;
    console.log('[RoadSense DB] Connected to MongoDB');
    return conn;
  } catch (err: unknown) {
    isConnecting = false;
    const msg = (err as Error)?.message || 'Failed to connect to MongoDB.';
    console.error('[RoadSense DB] Connection error:', msg);
    throw new DatabaseError(
      'DB_UNAVAILABLE',
      'Your report could not be saved. Database is temporarily unavailable.'
    );
  }
}

/**
 * Disconnect from MongoDB (useful in test tear-down and server shutdown).
 */
export async function disconnectDB(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    console.log('[RoadSense DB] Disconnected from MongoDB');
  }
}

/**
 * Returns true if MongoDB connection is established and ready.
 */
export function isDBConnected(): boolean {
  return mongoose.connection.readyState === 1;
}
