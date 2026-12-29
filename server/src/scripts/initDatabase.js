import { LOG_PREFIX } from '../config/env.js';
import { connectToDatabase, disconnectFromDatabase } from '../config/database.js';
import { initializeDatabase } from '../config/initializeDatabase.js';
import '../models/index.js';

async function run() {
  console.log(`${LOG_PREFIX} db:init starting. This creates collections and indexes. It never deletes data.`);

  try {
    await connectToDatabase();
  } catch (error) {
    console.error(`${LOG_PREFIX} Cannot reach MongoDB. The local MongoDB service must be running.`);
    console.error(`${LOG_PREFIX} Windows: Get-Service MongoDB. macOS: brew services start mongodb-community. Linux: sudo systemctl start mongod.`);
    console.error(`${LOG_PREFIX} Connection string: ${process.env.MONGODB_URI}`);
    process.exit(1);
  }

  try {
    const result = await initializeDatabase();
    console.log(`${LOG_PREFIX} Database initialized: ${result.database}.`);
    console.log(`${LOG_PREFIX} db:init finished. Nothing was deleted.`);
    await disconnectFromDatabase();
    process.exit(0);
  } catch (error) {
    console.error(`${LOG_PREFIX} db:init failed: ${error.message}`);
    await disconnectFromDatabase();
    process.exit(1);
  }
}

run();
