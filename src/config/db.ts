import mongoose from 'mongoose';
import { MongoClient } from 'mongodb';
import config from './index.js';

type DbCache = {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  client: MongoClient | null;
  clientPromise: Promise<MongoClient> | null;
};

const globalForDb = globalThis as unknown as { __greenbasketDbCache?: DbCache };

const cache: DbCache =
  globalForDb.__greenbasketDbCache ?? {
    conn: null,
    promise: null,
    client: null,
    clientPromise: null,
  };
globalForDb.__greenbasketDbCache = cache;

export async function connectDB(): Promise<typeof mongoose> {
  if (cache.conn) return cache.conn;
  if (!config.mongodbUri) throw new Error('MONGODB_URI is not set');

  if (!cache.promise) {
    cache.promise = mongoose
      .connect(config.mongodbUri, {
        bufferCommands: false,
        maxPoolSize: 5,
        serverSelectionTimeoutMS: 10000,
      })
      .then((m) => {
        cache.conn = m;
        return m;
      })
      .catch((error: unknown) => {
        cache.promise = null;
        throw error;
      });
  }
  return cache.promise;
}

export async function getMongoClient(): Promise<MongoClient> {
  if (cache.client) return cache.client;
  if (!config.mongodbUri) throw new Error('MONGODB_URI is not set');

  if (!cache.clientPromise) {
    const client = new MongoClient(config.mongodbUri, {
      maxPoolSize: 5,
      serverSelectionTimeoutMS: 10000,
    });
    cache.clientPromise = client
      .connect()
      .then((connected) => {
        cache.client = connected;
        return connected;
      })
      .catch((error: unknown) => {
        cache.clientPromise = null;
        throw error;
      });
  }
  return cache.clientPromise;
}

export async function pingDb(): Promise<void> {
  await connectDB();
  if (!mongoose.connection.db) throw new Error('Database is not connected');
  await mongoose.connection.db.admin().ping();
}
