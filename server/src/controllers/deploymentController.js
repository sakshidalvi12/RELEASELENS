import { Deployment } from '../models/Deployment.js';
import { ConfigurationSnapshot } from '../models/ConfigurationSnapshot.js';
import { DriftReport } from '../models/DriftReport.js';
import { Environment } from '../models/Environment.js';
import { Project } from '../models/Project.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { ApiError } from '../utils/ApiError.js';
import {
  parseBody,
  parseQuery,
  deploymentCreateSchema,
  deploymentUpdateSchema,
  rollbackCreateSchema,
  listQuerySchema
} from '../validators/index.js';
import { compareConfigurations, summarizeDifferences } from '../services/compare.js';
import { applyDriftRules, summarizeSeverities } from '../services/driftRules.js';
import { calculateRiskScore } from '../services/readinessScore.js';
import { buildRecommendations } from '../services/driftRecommendations.js';
import { calculateReadinessScore, buildChecklist, DEFAULT_CHECKLIST } from '../services/readinessScore.js';
import { canTransition, isActiveStatus } from '../services/deploymentStatus.js';
import { maskConfiguration } from '../services/snapshotMasking.js';
import { validateSnapshot } from '../services/snapshotValidation.js';
import { maskReportValue } from '../services/snapshotMasking.js';
import { env } from '../config/env.js';

async function assertProjectOwnership(projectId, userId) {
  const project = await Project.findById(projectId);
  if (!project || String(project.owner) !== String(userId)) {
    throw ApiError.notFound('Project not found.');
  }
  return project;
}

async function logActivity(user, project, action, entityId, description) {
  await ActivityLog.create({
    user: user._id,
    project: project._id,
    action,
    entityType: 'deployment',
    entityId,
    description,
    timestamp: new Date()
  });
}

export async function createDeployment(req, res) {
  const data = parseBody(deploymentCreateSchema, req.body);
  const project = await assertProjectOwnership(data.projectId, req.user._id);

  const sourceEnvironment = await Environment.findOne({
    _id: data.sourceEnvironmentId,
    project: project._id
  });
  const targetEnvironment = await Environment.findOne({
    _id: data.targetEnvironmentId,
    project: project._id
  });
  if (!sourceEnvironment || !targetEnvironment) {
    throw ApiError.notFound('Environment not found in this project.');
  }
  if (String(sourceEnvironment._id) === String(targetEnvironment._id)) {
    throw ApiError.badRequest('Source and target environments must differ.');
  }

  const snapshot = await ConfigurationSnapshot.findOne({
    _id: data.snapshotId,
    project: project._id
  });
  if (!snapshot) {
    throw ApiError.notFound('Snapshot not found in this project.');
  }
  if (String(snapshot.environment) !== String(targetEnvironment._id)) {
    throw ApiError.badRequest('The snapshot must belong to the target environment.');
  }

  const latest = await ConfigurationSnapshot.findOne({ environment: targetEnvironment._id })
    .sort({ version: -1 })
    .select('version');
  const stale = latest ? latest.version > snapshot.version : false;

  const differences = compareConfigurations(
    (await ConfigurationSnapshot.findOne({ environment: sourceEnvironment._id }).sort({ version: -1 }))?.configuration ?? {},
    snapshot.configuration
  );
  const findings = applyDriftRules(differences, project.policy, targetEnvironment.type);
  const severitySummary = summarizeSeverities(findings);

  const report = await DriftReport.create({
    project: project._id,
    sourceSnapshot: (await ConfigurationSnapshot.findOne({ environment: sourceEnvironment._id }).sort({ version: -1 }))?._id ?? snapshot._id,
    targetSnapshot: snapshot._id,
    differences: differences.map((difference) => ({
      ...difference,
      sourceValue: maskReportValue(difference.sourceValue),
      targetValue: maskReportValue(difference.targetValue)
    })),
    severitySummary,
    riskScore: calculateRiskScore(severitySummary),
    recommendations: buildRecommendations(findings, severitySummary, targetEnvironment.type)
  });

  const checklist = buildChecklist(severitySummary.critical);
  const readiness = calculateReadinessScore({
    critical: severitySummary.critical,
    warning: severitySummary.warning,
    checklist
  });

  const deployment = await Deployment.create({
    project: project._id,
    sourceEnvironment: sourceEnvironment._id,
    targetEnvironment: targetEnvironment._id,
    snapshot: snapshot._id,
    driftReport: report._id,
    readinessScore: readiness.score,
    scoreBreakdown: readiness.breakdown,
    status: 'Pending',
    checklist,
    notes: data.notes,
    stale
  });

  await logActivity(
    req.user,
    project,
    'deployment.created',
    deployment._id,
    `${req.user.name} started a release from "${sourceEnvironment.name}" to "${targetEnvironment.name}" with readiness ${readiness.score}.`
  );

  return res.status(201).json({ data: deployment });
}

async function refreshStaleness(deployment) {
  const latest = await ConfigurationSnapshot.findOne({ environment: deployment.targetEnvironment })
    .sort({ version: -1 })
    .select('version');
  const snapshot = await ConfigurationSnapshot.findById(deployment.snapshot).select('version');
  if (!latest || !snapshot) return deployment;
  const isStale = latest.version > snapshot.version;
  if (isStale !== deployment.stale) {
    deployment.stale = isStale;
    await deployment.save();
  }
  return deployment;
}

async function loadOwnedDeployment(deploymentId, userId) {
  const deployment = await Deployment.findById(deploymentId);
  if (!deployment) throw ApiError.notFound('Deployment not found.');
  const project = await Project.findById(deployment.project);
  if (!project || String(project.owner) !== String(userId)) {
    throw ApiError.notFound('Deployment not found.');
  }
  return { deployment, project };
}

export async function listDeployments(req, res) {
  const query = parseQuery(listQuerySchema, req.query);

  const project = await assertProjectOwnership(req.params.projectId, req.user._id);

  const filter = { project: project._id };
  if (query.status) filter.status = String(query.status);

  const deployments = await Deployment.find(filter).sort({ createdAt: -1 }).limit(100);

  for (const deployment of deployments) {
    await refreshStaleness(deployment);
  }

  return res.json({ data: deployments });
}

export async function getDeploymentDetail(req, res) {
  const { deployment } = await loadOwnedDeployment(req.params.id, req.user._id);
  await refreshStaleness(deployment);

  const [snapshot, driftReport, sourceEnvironment, targetEnvironment] = await Promise.all([
    ConfigurationSnapshot.findById(deployment.snapshot).select('version description createdAt'),
    DriftReport.findById(deployment.driftReport),
    Environment.findById(deployment.sourceEnvironment).select('name type'),
    Environment.findById(deployment.targetEnvironment).select('name type')
  ]);

  return res.json({
    data: {
      ...deployment.toObject(),
      snapshot,
      driftReport,
      sourceEnvironment,
      targetEnvironment
    }
  });
}

function approvalBlockers(deployment, driftReport) {
  const blockers = [];

  if (driftReport?.severitySummary?.critical > 0) {
    blockers.push('Critical findings must be fixed before approval. Critical findings cannot be overridden.');
  }

  const otherItems = deployment.checklist.filter((item) => item.id !== 'deployment-approval');
  const incomplete = otherItems.filter((item) => !item.completed).map((item) => item.title);
  if (incomplete.length > 0) {
    blockers.push(`Complete these checklist items first: ${incomplete.join(', ')}.`);
  }

  return blockers;
}

export async function updateDeployment(req, res) {
  const { deployment, project } = await loadOwnedDeployment(req.params.id, req.user._id);
  const data = parseBody(deploymentUpdateSchema, req.body);

  if (data.checklistItemId) {
    const item = deployment.checklist.find((entry) => entry.id === data.checklistItemId);
    if (!item) throw ApiError.notFound('Checklist item not found.');

    const completed = data.checklistItemCompleted !== false;
    if (item.kind === 'auto' && !completed) {
      throw ApiError.conflict(
        'The configuration verification item is set by the drift report and cannot be unticked.',
        'AUTO_ITEM_LOCKED'
      );
    }

    item.completed = completed;
    item.completedBy = completed ? req.user._id : null;
    item.completedAt = completed ? new Date() : null;
  }

  if (data.newChecklistItem) {
    const id = `custom-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    deployment.checklist.push({
      id,
      title: data.newChecklistItem,
      kind: 'manual',
      completed: false,
      completedBy: null,
      completedAt: null
    });
  }

  if (data.notes !== undefined) {
    deployment.notes = data.notes;
  }

  if (data.status) {
    if (!canTransition(deployment.status, data.status)) {
      throw ApiError.conflict(
        `A deployment cannot move from "${deployment.status}" to "${data.status}".`,
        'INVALID_STATUS_TRANSITION'
      );
    }

    if (data.status === 'Approved') {
      await refreshStaleness(deployment);
      if (deployment.stale) {
        throw ApiError.conflict(
          'A newer snapshot exists for the target environment. Re-evaluate the release against the latest snapshot before approving.',
          'STALE_SNAPSHOT'
        );
      }

      const driftReport = await DriftReport.findById(deployment.driftReport);
      const blockers = approvalBlockers(deployment, driftReport);
      if (blockers.length > 0) {
        throw ApiError.conflict(blockers.join(' '), 'APPROVAL_BLOCKED');
      }

      if (driftReport?.severitySummary?.warning > 0) {
        if (!data.overrideReason && !deployment.overrideReason) {
          throw ApiError.conflict(
            'Warnings remain. Write an override reason to approve with warnings.',
            'OVERRIDE_REASON_REQUIRED'
          );
        }
        if (data.overrideReason) {
          deployment.overrideReason = data.overrideReason;
        }
      }

      const approvalItem = deployment.checklist.find((item) => item.id === 'deployment-approval');
      if (approvalItem) {
        approvalItem.completed = true;
        approvalItem.completedBy = req.user._id;
        approvalItem.completedAt = new Date();
      }
      deployment.approvedBy = req.user._id;
    }

    deployment.status = data.status;
  }

  if (deployment.status !== 'Approved') {
    const readiness = calculateReadinessScore({
      critical: (await DriftReport.findById(deployment.driftReport))?.severitySummary?.critical ?? 0,
      warning: (await DriftReport.findById(deployment.driftReport))?.severitySummary?.warning ?? 0,
      checklist: deployment.checklist
    });
    deployment.readinessScore = readiness.score;
    deployment.scoreBreakdown = { ...deployment.scoreBreakdown?.toObject?.(), ...readiness.breakdown };
  }

  await deployment.save();
  await logActivity(
    req.user,
    project,
    data.status ? 'deployment.status_changed' : 'deployment.updated',
    deployment._id,
    data.status
      ? `${req.user.name} moved the release from "${deployment.sourceEnvironment}" to status "${data.status}".`
      : `${req.user.name} updated the release checklist.`
  );

  return res.json({ data: deployment });
}

export async function previewRollback(req, res) {
  const data = parseBody(rollbackCreateSchema, req.body);

  const snapshot = await ConfigurationSnapshot.findById(data.snapshotId);
  if (!snapshot) throw ApiError.notFound('Snapshot not found.');
  const project = await Project.findById(snapshot.project);
  if (!project || String(project.owner) !== String(req.user._id)) {
    throw ApiError.notFound('Snapshot not found.');
  }

  const environment = await Environment.findById(data.environmentId);
  if (!environment || String(environment.project) !== String(project._id)) {
    throw ApiError.notFound('Environment not found in this project.');
  }

  const current = await ConfigurationSnapshot.findOne({ environment: environment._id })
    .sort({ version: -1 });

  if (!current) {
    throw ApiError.conflict('There is no snapshot to roll back from.', 'NO_CURRENT_SNAPSHOT');
  }

  const differences = compareConfigurations(current.configuration, snapshot.configuration);
  const findings = applyDriftRules(differences, project.policy, environment.type);
  const severitySummary = summarizeSeverities(findings);

  return res.json({
    data: {
      environment: { id: environment._id, name: environment.name, type: environment.type },
      currentSnapshot: { id: current._id, version: current.version, createdAt: current.createdAt },
      rollbackSnapshot: { id: snapshot._id, version: snapshot.version, createdAt: snapshot.createdAt },
      differences: differences.map((difference) => ({
        ...difference,
        sourceValue: maskReportValue(difference.sourceValue),
        targetValue: maskReportValue(difference.targetValue)
      })),
      findings,
      severitySummary,
      riskScore: calculateRiskScore(severitySummary),
      recommendations: buildRecommendations(findings, severitySummary, environment.type)
    }
  });
}

export async function createRollbackSnapshot(req, res) {
  const data = parseBody(rollbackCreateSchema, req.body);

  const snapshot = await ConfigurationSnapshot.findById(data.snapshotId);
  if (!snapshot) throw ApiError.notFound('Snapshot not found.');
  const project = await Project.findById(snapshot.project);
  if (!project || String(project.owner) !== String(req.user._id)) {
    throw ApiError.notFound('Snapshot not found.');
  }

  const environment = await Environment.findById(data.environmentId);
  if (!environment || String(environment.project) !== String(project._id)) {
    throw ApiError.notFound('Environment not found in this project.');
  }

  const validation = validateSnapshot(snapshot.configuration);
  if (!validation.valid) {
    throw ApiError.badRequest('The stored snapshot is no longer valid.');
  }

  const latest = await ConfigurationSnapshot.findOne({ environment: environment._id })
    .sort({ version: -1 })
    .select('version');
  const nextVersion = (latest?.version ?? 0) + 1;

  const newSnapshot = await ConfigurationSnapshot.create({
    project: project._id,
    environment: environment._id,
    version: nextVersion,
    description:
      data.description ??
      `Rollback to v${snapshot.version} of ${environment.name}.`,
    configuration: maskConfiguration(snapshot.configuration, env.SNAPSHOT_HMAC_KEY),
    createdBy: req.user._id,
    createdAt: new Date()
  });

  await logActivity(
    req.user,
    project,
    'snapshot.rollback_created',
    newSnapshot._id,
    `${req.user.name} created snapshot v${newSnapshot.version} from v${snapshot.version} using the time machine.`
  );

  return res.status(201).json({ data: newSnapshot });
}

export const deploymentController = {
  createDeployment,
  listDeployments,
  getDeploymentDetail,
  updateDeployment,
  previewRollback,
  createRollbackSnapshot
};
