import mongoose from 'mongoose';
import { LOG_PREFIX } from './env.js';
import { getActiveDatabaseName } from './database.js';

export const MODEL_NAMES = [
  'User',
  'Project',
  'Environment',
  'ConfigurationSnapshot',
  'DriftReport',
  'Deployment',
  'ActivityLog'
];

export const COLLECTION_NAMES = [
  'users',
  'projects',
  'environments',
  'configurationsnapshots',
  'driftreports',
  'deployments',
  'activitylogs'
];

async function createCollectionFor(model) {
  const collectionName = model.collection.name;
  const db = mongoose.connection.db;
  
  // Check if collection exists
  const collections = await db.listCollections({ name: collectionName }).toArray();
  
  if (collections.length > 0) {
    console.log(`${LOG_PREFIX} Collection "${collectionName}" already exists. Reusing it.`);
    return;
  }
  
  // Create collection without schema validation to avoid auto-index creation
  try {
    await db.createCollection(collectionName);
    console.log(`${LOG_PREFIX} Created collection "${collectionName}".`);
  } catch (err) {
    if (err && err.code === 48) {
      console.log(`${LOG_PREFIX} Collection "${collectionName}" already exists. Reusing it.`);
      return;
    }
    throw err;
  }
}

async function createIndexesFor(model) {
  try {
    // First, get existing indexes and drop any that conflict with our named indexes
    const existingIndexes = await model.collection.listIndexes().toArray();
    const declaredIndexes = model.schema.indexes();
    
    for (const [indexSpec, options] of declaredIndexes) {
      if (options && options.name) {
        // Find indexes on the same fields but with different names
        const fieldKeys = Object.keys(indexSpec);
        
        for (const existing of existingIndexes) {
          if (existing.name === '_id_' || existing.name === options.name) continue;
          
          const existingKeys = Object.keys(existing.key || {});
          if (JSON.stringify(fieldKeys.sort()) === JSON.stringify(existingKeys.sort())) {
            try {
              await model.collection.dropIndex(existing.name);
              console.log(`${LOG_PREFIX} Dropped conflicting index "${existing.name}" on "${model.collection.name}".`);
            } catch (dropErr) {
              // Continue if drop fails
            }
          }
        }
      }
    }
    
    await model.createIndexes();
    const indexInfo = await model.collection.indexInformation();
    const indexNames = Object.keys(indexInfo);
    console.log(
      `${LOG_PREFIX} Indexes ready on "${model.collection.name}": ${indexNames.join(', ')}`
    );
    return indexNames;
  } catch (err) {
    console.error(
      `${LOG_PREFIX} Index creation failed for "${model.collection.name}": ${err.message}`
    );
    if (err.code === 67 || err.code === 85 || err.code === 86 || err.code === 11000) {
      console.error(
        `${LOG_PREFIX} Existing data conflicts with this index. No index was dropped. ` +
          'Fix the conflicting documents by hand, then start the server again.'
      );
    }
    throw err;
  }
}

async function verifyCollections() {
  const collections = await mongoose.connection.db
    .listCollections({}, { nameOnly: true })
    .toArray();
  const names = collections.map((c) => c.name);
  const missing = COLLECTION_NAMES.filter((name) => !names.includes(name));

  if (missing.length > 0) {
    throw new Error(
      `${LOG_PREFIX} Database initialization incomplete. Missing collections: ${missing.join(', ')}`
    );
  }

  console.log(`${LOG_PREFIX} Collections verified: ${names.sort().join(', ')}`);
}

async function verifyIndexes() {
  for (const modelName of MODEL_NAMES) {
    const model = mongoose.model(modelName);
    const indexInfo = await model.collection.indexInformation();
    const declared = Object.keys(model.schema.indexes().length ? model.schema.indexes() : {});
    const actualNames = Object.keys(indexInfo);

    for (const declaredIndex of model.schema.indexes()) {
      const options = declaredIndex[1] || {};
      if (!options.name) continue;
      if (!actualNames.includes(options.name)) {
        throw new Error(
          `${LOG_PREFIX} Index "${options.name}" is missing on "${model.collection.name}".`
        );
      }
    }

    console.log(
      `${LOG_PREFIX} Index check on "${model.collection.name}": ${actualNames.length} index(es) present.`
    );
  }
}

export async function initializeDatabase() {
  console.log(`${LOG_PREFIX} Checking MongoDB connection...`);
  const dbName = getActiveDatabaseName();
  if (!dbName) {
    throw new Error(`${LOG_PREFIX} No active MongoDB connection. Cannot initialize the database.`);
  }
  console.log(`${LOG_PREFIX} Database: ${dbName}`);

  console.log(`${LOG_PREFIX} Checking required collections...`);
  for (const modelName of MODEL_NAMES) {
    const model = mongoose.model(modelName);
    await createCollectionFor(model);
  }

  console.log(`${LOG_PREFIX} Checking required indexes...`);
  for (const modelName of MODEL_NAMES) {
    const model = mongoose.model(modelName);
    await createIndexesFor(model);
  }

  await verifyCollections();
  await verifyIndexes();

  console.log(`${LOG_PREFIX} Database initialization complete.`);
  return { database: dbName, collections: COLLECTION_NAMES.length };
}

export async function assertTestDatabase() {
  const name = getActiveDatabaseName();
  if (!name || !name.endsWith('_test')) {
    throw new Error(
      `${LOG_PREFIX} Tests refused: the active database "${name}" does not end in _test. ` +
        'Tests never run against a development or production database.'
    );
  }
  return name;
}
