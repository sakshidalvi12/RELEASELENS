import mongoose from 'mongoose';

export const TEST_DATABASE_URI =
  process.env.MONGODB_URI_TEST || 'mongodb://127.0.0.1:27017/releaselens_test';

export async function assertTestDatabase() {
  const name = mongoose.connection.db?.databaseName;
  if (!name || !name.endsWith('_test')) {
    throw new Error(
      `[ReleaseLens] Tests refused: the active database "${name}" does not end in _test. ` +
        'Tests never run against a development or production database.'
    );
  }
  return name;
}

export async function connectTestDatabase() {
  if (mongoose.connection.readyState === 1) {
    await assertTestDatabase();
    return;
  }
  await mongoose.connect(TEST_DATABASE_URI, { serverSelectionTimeoutMS: 3000 });
  await assertTestDatabase();
}

export async function clearTestDatabase() {
  if (mongoose.connection.readyState !== 1) return;
  const collections = await mongoose.connection.db
    .listCollections({}, { nameOnly: true })
    .toArray();
  for (const collection of collections) {
    await mongoose.connection.db.collection(collection.name).deleteMany({});
  }
}

export async function disconnectTestDatabase() {
  if (mongoose.connection.readyState === 1) {
    await mongoose.disconnect();
  }
}
