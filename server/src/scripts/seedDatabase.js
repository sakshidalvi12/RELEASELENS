import bcrypt from 'bcryptjs';
import { LOG_PREFIX, env } from '../config/env.js';
import { connectToDatabase, disconnectFromDatabase } from '../config/database.js';
import { initializeDatabase } from '../config/initializeDatabase.js';
import { User } from '../models/User.js';
import { Project } from '../models/Project.js';
import { Environment } from '../models/Environment.js';
import { ConfigurationSnapshot } from '../models/ConfigurationSnapshot.js';
import { DriftReport } from '../models/DriftReport.js';
import { Deployment } from '../models/Deployment.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { DEFAULT_POLICY } from '../models/Project.js';
import { compareConfigurations, summarizeDifferences } from '../services/compare.js';
import { applyDriftRules, summarizeSeverities } from '../services/driftRules.js';
import { calculateRiskScore, calculateReadinessScore, buildChecklist } from '../services/readinessScore.js';
import { buildRecommendations } from '../services/driftRecommendations.js';
import { maskConfiguration, maskReportValue } from '../services/snapshotMasking.js';

const DEMO_EMAIL = 'demo@releaselens.local';
const SEED_KEY = 'releaselens-demo-v1';
const PROJECT_NAME = 'Payment Gateway Service';

const STAGING_CONFIG = {
  NODE_ENV: 'staging',
  API_VERSION: 'v3',
  CACHE_ENABLED: true,
  LOG_LEVEL: 'info',
  MAX_CONNECTIONS: 100,
  FEATURE_PAYMENT: true,
  FEATURE_REFUNDS: true,
  RATE_LIMIT: 100,
  TIMEOUT_MS: 5000
};

const PRODUCTION_CONFIG = {
  NODE_ENV: 'production',
  API_VERSION: 'v2',
  CACHE_ENABLED: true,
  LOG_LEVEL: 'error',
  MAX_CONNECTIONS: 100,
  FEATURE_PAYMENT: false,
  TIMEOUT_MS: 5000,
  LEGACY_CHECKOUT: true
};

const DEVELOPMENT_CONFIG = {
  NODE_ENV: 'development',
  API_VERSION: 'v3',
  CACHE_ENABLED: false,
  LOG_LEVEL: 'debug',
  MAX_CONNECTIONS: 20,
  FEATURE_PAYMENT: true,
  FEATURE_REFUNDS: true,
  RATE_LIMIT: 1000,
  TIMEOUT_MS: 30000,
  DEBUG_QUERIES: true
};

function productionWithRateLimit() {
  return { ...PRODUCTION_CONFIG, RATE_LIMIT: 100 };
}

async function upsertDemoUser(password) {
  const passwordHash = await bcrypt.hash(password, 10);
  let created = false;
  const user = await User.findOneAndUpdate(
    { email: DEMO_EMAIL },
    {
      $set: { name: 'Demo User', passwordHash, role: 'user' },
      $setOnInsert: { email: DEMO_EMAIL }
    },
    { upsert: true, new: true }
  ).catch((error) => {
    if (error.code === 11000) created = true;
    throw error;
  });

  const existed = await User.countDocuments({ email: DEMO_EMAIL });
  return { user, created: existed === 1 && !created ? false : true };
}

async function upsertProject(ownerId) {
  const existing = await Project.findOne({ seedKey: SEED_KEY });
  if (existing) {
    if (String(existing.owner) !== String(ownerId)) {
      existing.owner = ownerId;
      await existing.save();
    }
    return existing;
  }
  return Project.create({
    name: PROJECT_NAME,
    nameKey: PROJECT_NAME.toLowerCase(),
    description:
      'Handles card payments, refunds and legacy checkout flows. ReleaseLens tracks its configuration across Development, Staging and Production.',
    projectType: 'service',
    repositoryUrl: 'https://github.com/example/payment-gateway-service',
    owner: ownerId,
    seedKey: SEED_KEY,
    policy: {
      requiredKeys: DEFAULT_POLICY.requiredKeys,
      rules: DEFAULT_POLICY.rules,
      scoreThresholds: DEFAULT_POLICY.scoreThresholds
    }
  });
}

async function upsertEnvironment(projectId, name, type, description) {
  const nameKey = name.toLowerCase();
  const existing = await Environment.findOne({ project: projectId, nameKey });
  if (existing) return existing;

  return Environment.create({
    project: projectId,
    name,
    nameKey,
    type,
    description
  });
}

async function upsertSnapshot(environmentId, projectId, userId, version, configuration, description) {
  const existing = await ConfigurationSnapshot.findOne({ environment: environmentId, version });
  if (existing) return existing;

  return ConfigurationSnapshot.create({
    project: projectId,
    environment: environmentId,
    version,
    description,
    configuration: maskConfiguration(configuration, env.SNAPSHOT_HMAC_KEY),
    createdBy: userId,
    createdAt: new Date()
  });
}

function buildReportData(source, target, policy, environmentType) {
  const differences = compareConfigurations(source.configuration, target.configuration);
  const findings = applyDriftRules(differences, policy, environmentType);
  const severitySummary = summarizeSeverities(findings);
  return {
    differences,
    findings,
    severitySummary,
    riskScore: calculateRiskScore(severitySummary),
    recommendations: buildRecommendations(findings, severitySummary, environmentType)
  };
}

async function upsertDriftReport(projectId, source, target, policy) {
  const existing = await DriftReport.findOne({
    sourceSnapshot: source._id,
    targetSnapshot: target._id
  });
  if (existing) return existing;

  const targetEnvironment = await Environment.findById(target.environment);
  const data = buildReportData(source, target, policy, targetEnvironment?.type ?? 'custom');

  return DriftReport.create({
    project: projectId,
    sourceSnapshot: source._id,
    sourceSnapshotVersion: source.version,
    targetSnapshot: target._id,
    targetSnapshotVersion: target.version,
    differences: data.differences.map((difference) => ({
      ...difference,
      sourceValue: maskReportValue(difference.sourceValue),
      targetValue: maskReportValue(difference.targetValue)
    })),
    severitySummary: data.severitySummary,
    riskScore: data.riskScore,
    recommendations: data.recommendations
  });
}

async function upsertDeployment(projectId, sourceEnvironment, targetEnvironment, snapshot, report, userId, notes) {
  const existing = await Deployment.findOne({
    project: projectId,
    sourceEnvironment: sourceEnvironment._id,
    targetEnvironment: targetEnvironment._id,
    snapshot: snapshot._id
  });
  if (existing) return existing;

  const checklist = buildChecklist(report.severitySummary.critical);
  const readiness = calculateReadinessScore({
    critical: report.severitySummary.critical,
    warning: report.severitySummary.warning,
    checklist
  });

  return Deployment.create({
    project: projectId,
    sourceEnvironment: sourceEnvironment._id,
    targetEnvironment: targetEnvironment._id,
    snapshot: snapshot._id,
    driftReport: report._id,
    readinessScore: readiness.score,
    scoreBreakdown: readiness.breakdown,
    status: 'Pending',
    checklist,
    notes,
    stale: false
  });
}

async function upsertActivity(user, project, action, entityId, description, timestamp) {
  const existing = await ActivityLog.findOne({ action, entityId, description });
  if (existing) return existing;
  return ActivityLog.create({
    user: user._id,
    project: project._id,
    action,
    entityType: 'seed',
    entityId,
    description,
    timestamp
  });
}

async function runSeed() {
  if (env.NODE_ENV === 'production') {
    console.error(`${LOG_PREFIX} db:seed refuses to run in production. Set NODE_ENV=development.`);
    return { ok: false };
  }

  if (!env.SEED_DEMO_PASSWORD) {
    console.error(
      `${LOG_PREFIX} db:seed needs SEED_DEMO_PASSWORD (at least 8 characters) in server/.env. This account is for development only.`
    );
    return { ok: false };
  }

  console.log(`${LOG_PREFIX} db:seed starting. Re-running it creates no duplicates.`);

  const demo = await upsertDemoUser(env.SEED_DEMO_PASSWORD);
  const project = await upsertProject(demo.user._id);
  const development = await upsertEnvironment(
    project._id,
    'Development',
    'development',
    'Local and CI work. High limits and verbose logging.'
  );
  const staging = await upsertEnvironment(
    project._id,
    'Staging',
    'staging',
    'Release candidate. Mirrors Production as closely as possible.'
  );
  const production = await upsertEnvironment(
    project._id,
    'Production',
    'production',
    'Live traffic. Locked down and minimal logging.'
  );

  const devSnapshot = await upsertSnapshot(
    development._id,
    project._id,
    demo.user._id,
    1,
    DEVELOPMENT_CONFIG,
    'Initial development configuration.'
  );
  const stagingSnapshot = await upsertSnapshot(
    staging._id,
    project._id,
    demo.user._id,
    1,
    STAGING_CONFIG,
    'Release candidate for payment service v3.'
  );
  const productionSnapshot = await upsertSnapshot(
    production._id,
    project._id,
    demo.user._id,
    1,
    PRODUCTION_CONFIG,
    'Live production configuration.'
  );
  const productionSnapshot2 = await upsertSnapshot(
    production._id,
    project._id,
    demo.user._id,
    2,
    productionWithRateLimit(),
    'After adding RATE_LIMIT=100 to match Staging.'
  );

  const policy = project.policy;
  const report1 = await upsertDriftReport(project._id, stagingSnapshot, productionSnapshot, policy);
  const report2 = await upsertDriftReport(project._id, stagingSnapshot, productionSnapshot2, policy);

  const deployment1 = await upsertDeployment(
    project._id,
    staging,
    production,
    productionSnapshot,
    report1,
    demo.user._id,
    'First attempt. RATE_LIMIT was missing from Production.'
  );

  // Tick six of the eight items. The auto item is already ticked when there are no
  // Critical findings, and the approval item is ticked only by the Approve action.
  const MANUAL_ITEMS_TO_TICK = ['database-connectivity', 'api-review', 'drift-review', 'security-review', 'testing-verification', 'rollback-plan'];
  const sixOfEight = deployment1.checklist.map((item) => {
    const tick = MANUAL_ITEMS_TO_TICK.includes(item.id);
    return {
      ...item.toObject(),
      completed: tick ? true : item.completed,
      completedBy: tick ? demo.user._id : item.completedBy,
      completedAt: tick ? new Date() : item.completedAt
    };
  });

  deployment1.checklist = sixOfEight;
  const readiness1 = calculateReadinessScore({
    critical: report1.severitySummary.critical,
    warning: report1.severitySummary.warning,
    checklist: sixOfEight
  });
  deployment1.readinessScore = readiness1.score;
  deployment1.scoreBreakdown = readiness1.breakdown;
  await deployment1.save();

  const deployment2 = await upsertDeployment(
    project._id,
    staging,
    production,
    productionSnapshot2,
    report2,
    demo.user._id,
    'Second attempt after adding RATE_LIMIT to Production.'
  );

  await upsertActivity(
    demo.user,
    project,
    'project.created',
    project._id,
    `${demo.user.name} created the project "${project.name}".`,
    new Date(Date.now() - 1000 * 60 * 60 * 24)
  );
  await upsertActivity(
    demo.user,
    project,
    'snapshot.created',
    stagingSnapshot._id,
    `${demo.user.name} saved snapshot v${stagingSnapshot.version} for "Staging".`,
    new Date(Date.now() - 1000 * 60 * 60 * 20)
  );
  await upsertActivity(
    demo.user,
    project,
    'snapshot.created',
    productionSnapshot._id,
    `${demo.user.name} saved snapshot v${productionSnapshot.version} for "Production".`,
    new Date(Date.now() - 1000 * 60 * 60 * 19)
  );
  await upsertActivity(
    demo.user,
    project,
    'comparison.created',
    report1._id,
    `${demo.user.name} compared Staging v${stagingSnapshot.version} with Production v${productionSnapshot.version}: ${report1.severitySummary.critical} Critical, ${report1.severitySummary.warning} Warning.`,
    new Date(Date.now() - 1000 * 60 * 60 * 18)
  );
  await upsertActivity(
    demo.user,
    project,
    'deployment.created',
    deployment1._id,
    `${demo.user.name} started a release from "Staging" to "Production" with readiness ${deployment1.readinessScore}.`,
    new Date(Date.now() - 1000 * 60 * 60 * 17)
  );

  console.log('');
  console.log('Seed summary');
  console.log(`  Demo login: ${DEMO_EMAIL} / password from SEED_DEMO_PASSWORD`);
  console.log(`  Project: ${project.name}`);
  console.log(
    `  Staging v1 -> Production v1: ${report1.severitySummary.critical} Critical, ${report1.severitySummary.warning} Warning, readiness ${deployment1.readinessScore}.`
  );
  console.log(
    `  Staging v1 -> Production v2: ${report2.severitySummary.critical} Critical, ${report2.severitySummary.warning} Warning, readiness ${deployment2.readinessScore}.`
  );
  console.log('');

  return { ok: true };
}

async function run() {
  try {
    await connectToDatabase();
  } catch (error) {
    console.error(`${LOG_PREFIX} Cannot reach MongoDB. The local MongoDB service must be running.`);
    console.error(`${LOG_PREFIX} Windows: Get-Service MongoDB. macOS: brew services start mongodb-community. Linux: sudo systemctl start mongod.`);
    process.exit(1);
  }

  try {
    await initializeDatabase();
    const result = await runSeed();
    await disconnectFromDatabase();
    process.exit(result.ok ? 0 : 1);
  } catch (error) {
    console.error(`${LOG_PREFIX} db:seed failed: ${error.message}`);
    await disconnectFromDatabase();
    process.exit(1);
  }
}

run();
