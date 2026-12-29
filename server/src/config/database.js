import mongoose from 'mongoose';
import { LOG_PREFIX } from './env.js';

const isTestRun = process.env.NODE_ENV === 'test';

export function getConnectionString() {
  if (isTestRun) {
    return process.env.MONGODB_URI_TEST || 'mongodb://127.0.0.1:27017/releaselens_test';
  }
  return process.env.MONGODB_URI;
}

let dbAvailable = false;

export function isDatabaseAvailable() {
  return dbAvailable;
}

export function setDatabaseAvailable(value) {
  dbAvailable = value;
}

export function getActiveDatabaseName() {
  if (mongoose.connection.readyState !== 1) return null;
  return mongoose.connection.db ? mongoose.connection.db.databaseName : null;
}

export async function connectToDatabase(uri = getConnectionString()) {
  if (!uri) {
    throw new Error(`${LOG_PREFIX} MONGODB_URI is not set.`);
  }

  if (mongoose.connection.readyState === 1) {
    setDatabaseAvailable(true);
    return mongoose.connection;
  }

  if (mongoose.connection.listeners('connected').length === 0) {
    mongoose.connection.on('connected', () => {
      setDatabaseAvailable(true);
      console.log(
        `${LOG_PREFIX} MongoDB connected. Database: ${getActiveDatabaseName() ?? 'unknown'}`
      );
    });

    mongoose.connection.on('error', (err) => {
      setDatabaseAvailable(false);
      console.error(`${LOG_PREFIX} MongoDB connection error: ${err.message}`);
    });

    mongoose.connection.on('disconnected', () => {
      setDatabaseAvailable(false);
      console.error(
        `${LOG_PREFIX} MongoDB disconnected. Requests will return 503 until it returns.`
      );
    });
  }

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 3000,
    maxPoolSize: 10
  });

  setDatabaseAvailable(true);
  console.log(
    `${LOG_PREFIX} MongoDB connected. Database: ${getActiveDatabaseName() ?? 'unknown'}`
  );
  return mongoose.connection;
}

export async function pingDatabase() {
  if (mongoose.connection.readyState !== 1) {
    return { ok: false, reason: 'Not connected to MongoDB' };
  }
  await mongoose.connection.db.admin().ping();
  return { ok: true };
}

export async function disconnectFromDatabase() {
  setDatabaseAvailable(false);
  await mongoose.disconnect();
}
