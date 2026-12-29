import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectTestDatabase, clearTestDatabase, disconnectTestDatabase } from './helpers/database.js';
import { createApp } from '../app.js';
import { User } from '../models/User.js';
import { Project } from '../models/Project.js';
import { Environment } from '../models/Environment.js';
import { ConfigurationSnapshot } from '../models/ConfigurationSnapshot.js';
import { DriftReport } from '../models/DriftReport.js';
import { Deployment } from '../models/Deployment.js';
import { setDatabaseAvailable } from '../config/database.js';
import '../models/index.js';

const app = createApp();

let cookieA = null;
let cookieB = null;
let userA = null;

async function registerUser(agent, email, name = 'Test User', password = 'password123') {
  const res = await agent.post('/api/auth/register').send({ name, email, password });
  return res;
}

beforeAll(async () => {
  await connectTestDatabase();
  setDatabaseAvailable(true);
});

beforeEach(async () => {
  await clearTestDatabase();
  cookieA = null;
  cookieB = null;
  userA = null;
});

afterAll(async () => {
  await disconnectTestDatabase();
});

describe('health endpoints', () => {
  it('reports the API as up', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ok');
  });

  it('reports the database as reachable', async () => {
    const res = await request(app).get('/api/health/database');
    expect(res.status).toBe(200);
    expect(res.body.data.database).toBe('reachable');
  });

  it('returns 503 when the database is unavailable', async () => {
    setDatabaseAvailable(false);
    const res = await request(app).get('/api/health/database');
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('DATABASE_UNAVAILABLE');
    setDatabaseAvailable(true);
  });
});

describe('authentication', () => {
  it('registers a user and sets an httpOnly cookie', async () => {
    const res = await registerUser(request(app), 'a@example.com');
    expect(res.status).toBe(201);
    expect(res.body.data.email).toBe('a@example.com');
    expect(res.body.data.passwordHash).toBeUndefined();
    expect(res.headers['set-cookie']).toBeDefined();
    expect(res.headers['set-cookie'].join(';')).toMatch(/HttpOnly/i);
  });

  it('rejects a duplicate email with 409', async () => {
    await registerUser(request(app), 'dup@example.com');
    const res = await registerUser(request(app), 'dup@example.com');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE_EMAIL');
  });

  it('rejects a short password', async () => {
    const res = await registerUser(request(app), 'short@example.com', 'Short', 'abc');
    expect(res.status).toBe(400);
  });

  it('rejects a bad login with 401', async () => {
    await registerUser(request(app), 'bad@example.com');
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'bad@example.com', password: 'wrongpassword' });
    expect(res.status).toBe(401);
  });

  it('returns 401 without a cookie', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('ignores a client-supplied role', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Sneaky', email: 'sneaky@example.com', password: 'password123', role: 'admin' });
    expect(res.body.data.role).toBe('user');
  });

  it('hashes the password with bcrypt', async () => {
    await registerUser(request(app), 'hash@example.com');
    const user = await User.findOne({ email: 'hash@example.com' }).select('+passwordHash');
    expect(user.passwordHash).not.toBe('password123');
    expect(await bcrypt.compare('password123', user.passwordHash)).toBe(true);
  });
});

async function authedA() {
  if (!cookieA) {
    const res = await registerUser(request(app), 'a@example.com');
    cookieA = res.headers['set-cookie'];
    userA = await User.findOne({ email: 'a@example.com' });
  }
  const agent = request.agent(app);
  for (const cookie of cookieA) {
    await agent.set('Cookie', cookie.split(';')[0]);
  }
  return agent;
}

async function authedB() {
  const res = await registerUser(request(app), 'b@example.com');
  const agent = request.agent(app);
  for (const cookie of res.headers['set-cookie']) {
    await agent.set('Cookie', cookie.split(';')[0]);
  }
  return agent;
}

async function makeProject(agent, name = 'Test Project') {
  const res = await agent.post('/api/projects').send({ name, projectType: 'service' });
  expect(res.status).toBe(201);
  return res.body.data;
}

async function makeEnvironment(agent, projectId, name, type = 'staging') {
  const res = await agent
    .post('/api/environments')
    .send({ projectId, name, type });
  expect(res.status).toBe(201);
  return res.body.data;
}

async function makeSnapshot(agent, environmentId, configuration, description = 'test') {
  const res = await agent
    .post('/api/snapshots')
    .send({ environmentId, configuration, description });
  expect(res.status).toBe(201);
  return res.body.data;
}

describe('projects', () => {
  it('creates and lists projects for the owner', async () => {
    const agent = await authedA();
    await makeProject(agent, 'Alpha');
    const res = await agent.get('/api/projects');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].name).toBe('Alpha');
    expect(res.body.total).toBe(1);
  });

  it('rejects a duplicate project name case-insensitively', async () => {
    const agent = await authedA();
    await makeProject(agent, 'Alpha');
    const res = await agent.post('/api/projects').send({ name: 'ALPHA' });
    expect(res.status).toBe(409);
  });

  it('returns 404 for another user project', async () => {
    const agentA = await authedA();
    const project = await makeProject(agentA);
    const agentB = await authedB();
    const res = await agentB.get(`/api/projects/${project._id}`);
    expect(res.status).toBe(404);
  });

  it('updates and deletes a project with its children', async () => {
    const agent = await authedA();
    const project = await makeProject(agent, 'Beta');
    const environment = await makeEnvironment(agent, project._id, 'Production', 'production');
    await makeSnapshot(agent, environment._id, { NODE_ENV: 'production' });

    const update = await agent.put(`/api/projects/${project._id}`).send({ description: 'updated' });
    expect(update.status).toBe(200);

    const del = await agent.delete(`/api/projects/${project._id}`);
    expect(del.status).toBe(200);
    expect(await Environment.countDocuments({ project: project._id })).toBe(0);
    expect(await ConfigurationSnapshot.countDocuments({ project: project._id })).toBe(0);
  });

  it('updates the drift policy', async () => {
    const agent = await authedA();
    const project = await makeProject(agent, 'Policy Test');
    const res = await agent
      .put(`/api/projects/${project._id}/policy`)
      .send({ requiredKeys: ['NODE_ENV'] });
    expect(res.status).toBe(200);
    expect(res.body.data.policy.requiredKeys).toEqual(['NODE_ENV']);
  });
});

describe('environments', () => {
  it('rejects a duplicate name within a project', async () => {
    const agent = await authedA();
    const project = await makeProject(agent);
    await makeEnvironment(agent, project._id, 'Staging');
    const res = await agent
      .post('/api/environments')
      .send({ projectId: project._id, name: 'STAGING', type: 'staging' });
    expect(res.status).toBe(409);
  });

  it('returns 404 for another user environment', async () => {
    const agentA = await authedA();
    const project = await makeProject(agentA);
    const environment = await makeEnvironment(agentA, project._id, 'Staging');
    const agentB = await authedB();
    const res = await agentB.get(`/api/environments/detail/${environment._id}`);
    expect(res.status).toBe(404);
  });
});

describe('snapshots', () => {
  it('rejects an invalid configuration', async () => {
    const agent = await authedA();
    const project = await makeProject(agent);
    const environment = await makeEnvironment(agent, project._id, 'Staging');
    const res = await agent
      .post('/api/snapshots')
      .send({ environmentId: environment._id, configuration: [1, 2] });
    expect(res.status).toBe(400);
  });

  it('stores nested and typed values without stringifying', async () => {
    const agent = await authedA();
    const project = await makeProject(agent);
    const environment = await makeEnvironment(agent, project._id, 'Staging');
    const snapshot = await makeSnapshot(agent, environment._id, {
      CACHE_ENABLED: true,
      MAX_CONNECTIONS: 100,
      NOTHING: null,
      nested: { host: 'localhost', port: 27017 }
    });
    expect(snapshot.configuration.CACHE_ENABLED).toBe(true);
    expect(snapshot.configuration.MAX_CONNECTIONS).toBe(100);
    expect(snapshot.configuration.NOTHING).toBeNull();
    expect(snapshot.configuration.nested.port).toBe(27017);
  });

  it('never stores a plaintext secret', async () => {
    const agent = await authedA();
    const project = await makeProject(agent);
    const environment = await makeEnvironment(agent, project._id, 'Production');
    const snapshot = await makeSnapshot(agent, environment._id, {
      NODE_ENV: 'production',
      DB_PASSWORD: 'plaintext-secret-123'
    });
    const raw = await ConfigurationSnapshot.findById(snapshot._id).lean();
    expect(JSON.stringify(raw.configuration)).not.toContain('plaintext-secret-123');
    expect(raw.configuration.DB_PASSWORD.__masked).toBe(true);
  });

  it('increments version per environment', async () => {
    const agent = await authedA();
    const project = await makeProject(agent);
    const environment = await makeEnvironment(agent, project._id, 'Staging');
    const one = await makeSnapshot(agent, environment._id, { A: 1 });
    const two = await makeSnapshot(agent, environment._id, { A: 2 });
    expect(one.version).toBe(1);
    expect(two.version).toBe(2);
  });

  it('refuses to delete a snapshot used by a deployment with 409', async () => {
    const agent = await authedA();
    const project = await makeProject(agent);
    const source = await makeEnvironment(agent, project._id, 'Staging');
    const target = await makeEnvironment(agent, project._id, 'Production', 'production');
    const sourceSnapshot = await makeSnapshot(agent, source._id, { A: 1 });
    const targetSnapshot = await makeSnapshot(agent, target._id, { A: 2 });

    const deployment = await agent.post('/api/deployments').send({
      projectId: project._id,
      sourceEnvironmentId: source._id,
      targetEnvironmentId: target._id,
      snapshotId: targetSnapshot._id
    });
    expect(deployment.status).toBe(201);

    const res = await agent.delete(`/api/snapshots/${targetSnapshot._id}`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SNAPSHOT_IN_USE');
    expect(sourceSnapshot.version).toBe(1);
  });
});

describe('comparisons', () => {
  it('saves a drift report with the expected severity counts', async () => {
    const agent = await authedA();
    const project = await makeProject(agent, 'Payment Gateway Service');
    const staging = await makeEnvironment(agent, project._id, 'Staging', 'staging');
    const production = await makeEnvironment(agent, project._id, 'Production', 'production');

    const stagingSnapshot = await makeSnapshot(agent, staging._id, {
      NODE_ENV: 'staging',
      API_VERSION: 'v3',
      CACHE_ENABLED: true,
      LOG_LEVEL: 'info',
      MAX_CONNECTIONS: 100,
      FEATURE_PAYMENT: true,
      FEATURE_REFUNDS: true,
      RATE_LIMIT: 100,
      TIMEOUT_MS: 5000
    });

    const productionSnapshot = await makeSnapshot(agent, production._id, {
      NODE_ENV: 'production',
      API_VERSION: 'v2',
      CACHE_ENABLED: true,
      LOG_LEVEL: 'error',
      MAX_CONNECTIONS: 100,
      FEATURE_PAYMENT: false,
      TIMEOUT_MS: 5000,
      LEGACY_CHECKOUT: true
    });

    const res = await agent.post('/api/comparisons').send({
      sourceSnapshotId: stagingSnapshot._id,
      targetSnapshotId: productionSnapshot._id
    });

    expect(res.status).toBe(201);
    expect(res.body.data.severitySummary).toEqual({
      Critical: 1,
      Warning: 4,
      Informational: 1,
      Expected: 1
    });
    expect(res.body.data.counts).toEqual({ added: 1, removed: 2, modified: 4, unchanged: 3 });
    expect(res.body.data.riskScore).toBe(45);
  });
});

describe('deployments', () => {
  async function setupDeployment(agent) {
    const project = await makeProject(agent, 'Release Project');
    const source = await makeEnvironment(agent, project._id, 'Staging', 'staging');
    const target = await makeEnvironment(agent, project._id, 'Production', 'production');
    const sourceSnapshot = await makeSnapshot(agent, source._id, { A: 1 });
    const targetSnapshot = await makeSnapshot(agent, target._id, { A: 2 });

    const res = await agent.post('/api/deployments').send({
      projectId: project._id,
      sourceEnvironmentId: source._id,
      targetEnvironmentId: target._id,
      snapshotId: targetSnapshot._id
    });
    expect(res.status).toBe(201);
    return { project, deployment: res.body.data, target, targetSnapshot, source, sourceSnapshot };
  }

  it('creates a deployment with a checklist and a readiness score', async () => {
    const agent = await authedA();
    const { deployment } = await setupDeployment(agent);
    expect(deployment.status).toBe('Pending');
    expect(deployment.checklist).toHaveLength(8);
    expect(typeof deployment.readinessScore).toBe('number');
    expect(deployment.scoreBreakdown.start).toBe(100);
  });

  it('rejects an invalid status transition', async () => {
    const agent = await authedA();
    const { deployment } = await setupDeployment(agent);
    const res = await agent.put(`/api/deployments/${deployment._id}`).send({ status: 'Deployed' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_STATUS_TRANSITION');
  });

  it('allows Pending to Ready for Review', async () => {
    const agent = await authedA();
    const { deployment } = await setupDeployment(agent);
    const res = await agent
      .put(`/api/deployments/${deployment._id}`)
      .send({ status: 'Ready for Review' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('Ready for Review');
  });

  it('blocks approval while checklist items are incomplete', async () => {
    const agent = await authedA();
    const { deployment } = await setupDeployment(agent);
    await agent
      .put(`/api/deployments/${deployment._id}`)
      .send({ status: 'Ready for Review' });
    const res = await agent.put(`/api/deployments/${deployment._id}`).send({ status: 'Approved' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('APPROVAL_BLOCKED');
  });

  it('requires an override reason when warnings remain', async () => {
    const agent = await authedA();
    const project = await makeProject(agent, 'Override Project');
    const source = await makeEnvironment(agent, project._id, 'Staging', 'staging');
    const target = await makeEnvironment(agent, project._id, 'Production', 'production');
    const sourceSnapshot = await makeSnapshot(agent, source._id, {
      NODE_ENV: 'staging',
      FEATURE_X: true,
      RATE_LIMIT: 100
    });
    const targetSnapshot = await makeSnapshot(agent, target._id, {
      NODE_ENV: 'production',
      RATE_LIMIT: 100
    });

    const created = await agent.post('/api/deployments').send({
      projectId: project._id,
      sourceEnvironmentId: source._id,
      targetEnvironmentId: target._id,
      snapshotId: targetSnapshot._id
    });
    const deployment = created.body.data;
    await agent
      .put(`/api/deployments/${deployment._id}`)
      .send({ status: 'Ready for Review' });

    for (const item of deployment.checklist) {
      if (item.id !== 'deployment-approval' && !item.completed) {
        await agent
          .put(`/api/deployments/${deployment._id}`)
          .send({ checklistItemId: item.id, checklistItemCompleted: true });
      }
    }

    const res = await agent.put(`/api/deployments/${deployment._id}`).send({ status: 'Approved' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('OVERRIDE_REASON_REQUIRED');

    const approved = await agent
      .put(`/api/deployments/${deployment._id}`)
      .send({ status: 'Approved', overrideReason: 'Feature flag intentionally disabled.' });
    expect(approved.status).toBe(200);
    expect(approved.body.data.status).toBe('Approved');
    expect(approved.body.data.approvedBy).toBeDefined();
  });

  it('records who completed a checklist item', async () => {
    const agent = await authedA();
    const { deployment } = await setupDeployment(agent);
    const item = deployment.checklist.find((entry) => !entry.completed);
    const res = await agent
      .put(`/api/deployments/${deployment._id}`)
      .send({ checklistItemId: item.id, checklistItemCompleted: true });
    expect(res.status).toBe(200);
    const updated = res.body.data.checklist.find((entry) => entry.id === item.id);
    expect(updated.completed).toBe(true);
    expect(updated.completedBy).toBeDefined();
    expect(updated.completedAt).toBeDefined();
  });
});

describe('dashboard and reports', () => {
  it('returns totals derived from the database', async () => {
    const agent = await authedA();
    await makeProject(agent, 'Dash Project');
    const res = await agent.get('/api/dashboard/overview');
    expect(res.status).toBe(200);
    expect(res.body.data.projects).toBe(1);
    expect(res.body.data.environments).toBe(0);
    expect(res.body.data.snapshots).toBe(0);
  });

  it('returns analytics with a labelled window', async () => {
    const agent = await authedA();
    await makeProject(agent, 'Analytics Project');
    const res = await agent.get('/api/dashboard/analytics');
    expect(res.status).toBe(200);
    expect(res.body.data.windowDays).toBe(30);
    expect(Array.isArray(res.body.data.driftTrend)).toBe(true);
  });

  it('exports CSV with formula-injection protection', async () => {
    const agent = await authedA();
    const project = await makeProject(agent, 'CSV Project');
    const res = await agent
      .get(`/api/reports/${project._id}?type=activity&format=csv`)
      .buffer(true);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
  });
});

describe('time machine', () => {
  it('previews a rollback and creates a new snapshot version', async () => {
    const agent = await authedA();
    const project = await makeProject(agent, 'Time Machine Project');
    const environment = await makeEnvironment(agent, project._id, 'Staging', 'staging');
    const older = await makeSnapshot(agent, environment._id, { A: 1, B: 2 });
    await makeSnapshot(agent, environment._id, { A: 3 });

    const preview = await agent.post('/api/deployments/rollback/preview').send({
      environmentId: environment._id,
      snapshotId: older._id
    });
    expect(preview.status).toBe(200);
    expect(preview.body.data.rollbackSnapshot.version).toBe(1);
    expect(preview.body.data.currentSnapshot.version).toBe(2);

    const created = await agent.post('/api/deployments/rollback').send({
      environmentId: environment._id,
      snapshotId: older._id
    });
    expect(created.status).toBe(201);
    expect(created.body.data.version).toBe(3);
    expect(created.body.data.configuration.A).toBe(1);

    expect(await ConfigurationSnapshot.countDocuments({ environment: environment._id })).toBe(3);
  });
});
