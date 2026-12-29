import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import mongoose from 'mongoose';
import { connectTestDatabase, disconnectTestDatabase, assertTestDatabase } from './helpers/database.js';
import { initializeDatabase } from '../config/initializeDatabase.js';
import { COLLECTION_NAMES } from '../config/initializeDatabase.js';
import '../models/index.js';

describe('database initialization', () => {
  beforeAll(async () => {
    await connectTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  it('refuses to run unless the database name ends in _test', async () => {
    const name = await assertTestDatabase();
    expect(name.endsWith('_test')).toBe(true);
  });

  it('creates all seven collections', async () => {
    await initializeDatabase();
    const collections = await mongoose.connection.db
      .listCollections({}, { nameOnly: true })
      .toArray();
    const names = collections.map((collection) => collection.name);
    for (const required of COLLECTION_NAMES) {
      expect(names).toContain(required);
    }
  });

  it('is idempotent when run repeatedly', async () => {
    await initializeDatabase();
    await initializeDatabase();
    const collections = await mongoose.connection.db
      .listCollections({}, { nameOnly: true })
      .toArray();
    expect(collections.map((collection) => collection.name).sort()).toEqual(
      [...COLLECTION_NAMES].sort()
    );
  });

  it('creates every declared index', async () => {
    await initializeDatabase();

    const expected = {
      users: ['email_unique', '_id_'],
      projects: ['owner_namekey_unique', 'owner_created', 'seedkey_unique', '_id_'],
      environments: ['project_namekey_unique', 'project_created', '_id_'],
      configurationsnapshots: [
        'environment_version_unique',
        'project_created',
        'project_environment',
        '_id_'
      ],
      driftreports: ['project_created', 'sourcesnapshot', 'targetsnapshot', '_id_'],
      deployments: ['project_created', 'project_status', 'status', '_id_'],
      activitylogs: ['project_timestamp', 'user', 'timestamp', '_id_']
    };

    for (const [collection, indexNames] of Object.entries(expected)) {
      const info = await mongoose.connection.db.collection(collection).indexInformation();
      const actual = Object.keys(info);
      for (const name of indexNames) {
        expect(actual, `${collection} is missing index ${name}`).toContain(name);
      }
    }
  });

  it('does not duplicate data when initialization repeats', async () => {
    const { User } = await import('../models/User.js');
    await User.init();
    const before = await mongoose.connection.db.collection('users').countDocuments();
    await initializeDatabase();
    const after = await mongoose.connection.db.collection('users').countDocuments();
    expect(after).toBe(before);
  });
});
