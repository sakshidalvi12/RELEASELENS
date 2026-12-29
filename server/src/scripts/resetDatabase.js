import mongoose from 'mongoose';
import { LOG_PREFIX } from '../config/env.js';
import { connectToDatabase, disconnectFromDatabase } from '../config/database.js';

function databaseNameFromUri(uri) {
  if (!uri) return null;
  const withoutQuery = uri.split('?')[0];
  const part = withoutQuery.split('/').pop();
  return part ? decodeURIComponent(part) : null;
}

async function run() {
  if (process.env.NODE_ENV === 'production') {
    console.error(`${LOG_PREFIX} db:reset refuses to run in production.`);
    process.exit(1);
  }

  const args = process.argv.slice(2);
  const confirmIndex = args.indexOf('--confirm');
  const confirmValue = confirmIndex >= 0 ? args[confirmIndex + 1] : null;
  const databaseName = databaseNameFromUri(process.env.MONGODB_URI);

  if (!databaseName || !confirmValue || confirmValue !== databaseName) {
    console.error(`${LOG_PREFIX} db:reset deletes every collection in the database.`);
    console.error(
      `${LOG_PREFIX} To run it, use: npm run db:reset -- --confirm ${databaseName ?? '<database-name>'}`
    );
    process.exit(1);
  }

  console.log(`${LOG_PREFIX} Resetting database "${databaseName}". This deletes all application data.`);

  try {
    await connectToDatabase();
    const collections = await mongoose.connection.db
      .listCollections({}, { nameOnly: true })
      .toArray();

    for (const collection of collections) {
      await mongoose.connection.db.collection(collection.name).drop();
      console.log(`${LOG_PREFIX} Dropped collection "${collection.name}".`);
    }

    await disconnectFromDatabase();
    console.log(`${LOG_PREFIX} Database reset complete.`);
    process.exit(0);
  } catch (error) {
    console.error(`${LOG_PREFIX} db:reset failed: ${error.message}`);
    await disconnectFromDatabase();
    process.exit(1);
  }
}

run();
