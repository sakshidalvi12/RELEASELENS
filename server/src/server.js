import { env, LOG_PREFIX } from './config/env.js';
import { connectToDatabase, getActiveDatabaseName } from './config/database.js';
import { initializeDatabase } from './config/initializeDatabase.js';
import { createApp } from './app.js';
import './models/index.js';

async function start() {
  console.log(`${LOG_PREFIX} Starting backend...`);
  console.log(`${LOG_PREFIX} Checking MongoDB connection...`);

  try {
    await connectToDatabase();
  } catch (error) {
    console.error(`${LOG_PREFIX} Cannot reach MongoDB.`);
    console.error(`${LOG_PREFIX} The local MongoDB service must be running.`);
    console.error(
      `${LOG_PREFIX} Windows: run "Get-Service MongoDB". It should report Running.`
    );
    console.error(
      `${LOG_PREFIX} macOS: run "brew services start mongodb-community".`
    );
    console.error(`${LOG_PREFIX} Linux: run "sudo systemctl start mongod".`);
    console.error(`${LOG_PREFIX} Connection string: ${process.env.MONGODB_URI}`);
    process.exit(1);
  }

  try {
    await initializeDatabase();
  } catch (error) {
    console.error(`${LOG_PREFIX} Database initialization failed: ${error.message}`);
    process.exit(1);
  }

  const app = createApp();

  process.on('uncaughtException', (error) => {
    console.error(`${LOG_PREFIX} Uncaught exception: ${error.message}`);
    process.exit(1);
  });

  process.on('unhandledRejection', (reason) => {
    console.error(`${LOG_PREFIX} Unhandled rejection: ${String(reason)}`);
  });

  app.listen(env.PORT, () => {
    console.log(`${LOG_PREFIX} Backend ready.`);
    console.log(`${LOG_PREFIX} API running on port ${env.PORT}.`);
    console.log(`${LOG_PREFIX} Database: ${getActiveDatabaseName()}`);
  });
}

start();
