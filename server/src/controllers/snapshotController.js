import { ConfigurationSnapshot } from '../models/ConfigurationSnapshot.js';
import { Environment } from '../models/Environment.js';
import { Project } from '../models/Project.js';
import { Deployment } from '../models/Deployment.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { ApiError } from '../utils/ApiError.js';
import { parseBody, snapshotCreateSchema } from '../validators/index.js';
import { validateSnapshot } from '../services/snapshotValidation.js';
import { maskConfiguration } from '../services/snapshotMasking.js';
import { env } from '../config/env.js';

async function assertEnvironmentOwnership(environmentId, userId) {
  const environment = await Environment.findById(environmentId);
  if (!environment) throw ApiError.notFound('Environment not found.');
  const project = await Project.findById(environment.project);
  if (!project || String(project.owner) !== String(userId)) {
    throw ApiError.notFound('Environment not found.');
  }
  return { environment, project };
}

async function logActivity(user, projectId, action, entityId, description) {
  await ActivityLog.create({
    user: user._id,
    project: projectId,
    action,
    entityType: 'snapshot',
    entityId,
    description,
    timestamp: new Date()
  });
}

export async function createSnapshot(req, res) {
  const data = parseBody(snapshotCreateSchema, req.body);
  const { environment, project } = await assertEnvironmentOwnership(data.environmentId, req.user._id);

  const validation = validateSnapshot(data.configuration);
  if (!validation.valid) {
    throw ApiError.badRequest(validation.message);
  }

  const masked = maskConfiguration(data.configuration, env.SNAPSHOT_HMAC_KEY);

  const lastSnapshot = await ConfigurationSnapshot.findOne({ environment: environment._id })
    .sort({ version: -1 })
    .select('version');
  const nextVersion = (lastSnapshot?.version ?? 0) + 1;

  let snapshot;
  try {
    snapshot = await ConfigurationSnapshot.create({
      project: project._id,
      environment: environment._id,
      version: nextVersion,
      description: data.description,
      configuration: masked,
      createdBy: req.user._id,
      createdAt: new Date()
    });
  } catch (err) {
    if (err.code === 11000) {
      throw ApiError.conflict(
        'A snapshot with this version was created at the same time. Try again.',
        'DUPLICATE_SNAPSHOT_VERSION'
      );
    }
    throw err;
  }

  await logActivity(
    req.user,
    project._id,
    'snapshot.created',
    snapshot._id,
    `${req.user.name} saved snapshot v${snapshot.version} for "${environment.name}".`
  );

  return res.status(201).json({ data: snapshot });
}

export async function listSnapshots(req, res) {
  const { environment, project } = await assertEnvironmentOwnership(req.params.environmentId, req.user._id);

  const snapshots = await ConfigurationSnapshot.find({ environment: environment._id })
    .sort({ version: -1 })
    .populate({ path: 'createdBy', select: 'name email' });

  return res.json({ data: snapshots, projectId: project._id });
}

export async function getSnapshotDetail(req, res) {
  const snapshot = await ConfigurationSnapshot.findById(req.params.id);
  if (!snapshot) throw ApiError.notFound('Snapshot not found.');

  const environment = await Environment.findById(snapshot.environment);
  if (!environment) throw ApiError.notFound('Snapshot not found.');
  const project = await Project.findById(snapshot.project);
  if (!project || String(project.owner) !== String(req.user._id)) {
    throw ApiError.notFound('Snapshot not found.');
  }

  const createdBy = await snapshot.populate({ path: 'createdBy', select: 'name email' });

  return res.json({
    data: {
      ...createdBy.toObject(),
      environment: { id: environment._id, name: environment.name, type: environment.type }
    }
  });
}

export async function deleteSnapshot(req, res) {
  const snapshot = await ConfigurationSnapshot.findById(req.params.id);
  if (!snapshot) throw ApiError.notFound('Snapshot not found.');

  const environment = await Environment.findById(snapshot.environment);
  if (!environment) throw ApiError.notFound('Snapshot not found.');
  const project = await Project.findById(snapshot.project);
  if (!project || String(project.owner) !== String(req.user._id)) {
    throw ApiError.notFound('Snapshot not found.');
  }

  const usage = await Deployment.countDocuments({ snapshot: snapshot._id });
  if (usage > 0) {
    throw ApiError.conflict(
      'This snapshot is used by a deployment and cannot be deleted.',
      'SNAPSHOT_IN_USE'
    );
  }

  await DriftReportDeleteForSnapshot(snapshot._id);
  await ConfigurationSnapshot.deleteOne({ _id: snapshot._id });

  await logActivity(
    req.user,
    project._id,
    'snapshot.deleted',
    snapshot._id,
    `${req.user.name} deleted snapshot v${snapshot.version} of "${environment.name}".`
  );

  return res.json({ data: { deleted: true } });
}

async function DriftReportDeleteForSnapshot(snapshotId) {
  const { DriftReport } = await import('../models/DriftReport.js');
  await DriftReport.deleteMany({
    $or: [{ sourceSnapshot: snapshotId }, { targetSnapshot: snapshotId }]
  });
}

export const snapshotController = {
  createSnapshot,
  listSnapshots,
  getSnapshotDetail,
  deleteSnapshot
};
