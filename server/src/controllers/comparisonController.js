import { ConfigurationSnapshot } from '../models/ConfigurationSnapshot.js';
import { DriftReport } from '../models/DriftReport.js';
import { Environment } from '../models/Environment.js';
import { Project } from '../models/Project.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { ApiError } from '../utils/ApiError.js';
import { parseBody, comparisonCreateSchema } from '../validators/index.js';
import { compareConfigurations, summarizeDifferences } from '../services/compare.js';
import { applyDriftRules, summarizeSeverities } from '../services/driftRules.js';
import { calculateRiskScore } from '../services/readinessScore.js';
import { buildRecommendations } from '../services/driftRecommendations.js';
import { maskReportValue } from '../services/snapshotMasking.js';

async function loadOwnedSnapshot(snapshotId, userId) {
  const snapshot = await ConfigurationSnapshot.findById(snapshotId);
  if (!snapshot) throw ApiError.notFound('Snapshot not found.');
  const project = await Project.findById(snapshot.project);
  if (!project || String(project.owner) !== String(userId)) {
    throw ApiError.notFound('Snapshot not found.');
  }
  return { snapshot, project };
}

export async function createComparison(req, res) {
  const data = parseBody(comparisonCreateSchema, req.body);

  if (data.sourceSnapshotId === data.targetSnapshotId) {
    throw ApiError.badRequest('Pick two different snapshots to compare.');
  }

  const { snapshot: source, project } = await loadOwnedSnapshot(data.sourceSnapshotId, req.user._id);
  const { snapshot: target } = await loadOwnedSnapshot(data.targetSnapshotId, req.user._id);

  if (String(source.project) !== String(target.project)) {
    throw ApiError.badRequest('Both snapshots must belong to the same project.');
  }

  const targetEnvironment = await Environment.findById(target.environment);
  const environmentType = targetEnvironment?.type ?? 'custom';

  const differences = compareConfigurations(source.configuration, target.configuration);
  const findings = applyDriftRules(differences, project.policy, environmentType);
  const severitySummary = summarizeSeverities(findings);
  const counts = summarizeDifferences(differences);
  const riskScore = calculateRiskScore(severitySummary);
  const recommendations = buildRecommendations(findings, severitySummary, environmentType);

  const maskedDifferences = differences.map((difference) => ({
    ...difference,
    sourceValue: maskReportValue(difference.sourceValue),
    targetValue: maskReportValue(difference.targetValue)
  }));

  const report = await DriftReport.create({
    project: project._id,
    sourceSnapshot: source._id,
    targetSnapshot: target._id,
    differences: maskedDifferences,
    severitySummary,
    riskScore,
    recommendations
  });

  await ActivityLog.create({
    user: req.user._id,
    project: project._id,
    action: 'comparison.created',
    entityType: 'driftreport',
    entityId: report._id,
    description: `${req.user.name} compared v${source.version} with v${target.version}: ${severitySummary.critical} Critical, ${severitySummary.warning} Warning.`,
    timestamp: new Date()
  });

  return res.status(201).json({
    data: {
      ...report.toObject(),
      findings,
      counts,
      source: { id: source._id, version: source.version, environmentId: source.environment },
      target: { id: target._id, version: target.version, environmentId: target.environment },
      environmentType
    }
  });
}

export async function getComparison(req, res) {
  const report = await DriftReport.findById(req.params.id);
  if (!report) throw ApiError.notFound('Report not found.');

  const project = await Project.findById(report.project);
  if (!project || String(project.owner) !== String(req.user._id)) {
    throw ApiError.notFound('Report not found.');
  }

  return res.json({ data: report });
}

export async function listDriftForProject(req, res) {
  const project = await Project.findById(req.params.projectId);
  if (!project || String(project.owner) !== String(req.user._id)) {
    throw ApiError.notFound('Project not found.');
  }

  const reports = await DriftReport.find({ project: project._id }).sort({ createdAt: -1 });

  return res.json({ data: reports });
}

export async function getDriftReport(req, res) {
  const report = await DriftReport.findById(req.params.id);
  if (!report) throw ApiError.notFound('Report not found.');
  const project = await Project.findById(report.project);
  if (!project || String(project.owner) !== String(req.user._id)) {
    throw ApiError.notFound('Report not found.');
  }
  return res.json({ data: report });
}

export const comparisonController = {
  createComparison,
  getComparison,
  listDriftForProject,
  getDriftReport
};
