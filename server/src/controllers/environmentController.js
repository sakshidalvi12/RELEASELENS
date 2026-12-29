import { Environment } from '../models/Environment.js';
import { Project } from '../models/Project.js';
import { ConfigurationSnapshot } from '../models/ConfigurationSnapshot.js';
import { DriftReport } from '../models/DriftReport.js';
import { Deployment } from '../models/Deployment.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { ApiError } from '../utils/ApiError.js';
import { parseBody, parseQuery, environmentCreateSchema, environmentUpdateSchema } from '../validators/index.js';
import { normalizeKey } from '../utils/params.js';

async function assertProjectOwnership(projectId, userId) {
  const project = await Project.findById(projectId);
  if (!project || String(project.owner) !== String(userId)) {
    throw ApiError.notFound('Project not found.');
  }
  return project;
}

async function assertEnvironmentOwnership(environmentId, userId) {
  const environment = await Environment.findById(environmentId);
  if (!environment) throw ApiError.notFound('Environment not found.');
  await assertProjectOwnership(environment.project, userId);
  return environment;
}

async function logActivity(user, project, action, entityId, description) {
  await ActivityLog.create({
    user: user._id,
    project: project._id,
    action,
    entityType: 'environment',
    entityId,
    description,
    timestamp: new Date()
  });
}

export async function createEnvironment(req, res) {
  const data = parseBody(environmentCreateSchema, req.body);
  const project = await assertProjectOwnership(data.projectId, req.user._id);
  const nameKey = normalizeKey(data.name);

  const duplicate = await Environment.findOne({ project: project._id, nameKey }).select('_id');
  if (duplicate) {
    throw ApiError.conflict(
      'This project already has an environment with that name.',
      'DUPLICATE_ENVIRONMENT_NAME'
    );
  }

  const environment = await Environment.create({
    project: project._id,
    name: data.name,
    nameKey,
    type: data.type ?? 'development',
    description: data.description,
    status: data.status ?? 'active'
  });

  await logActivity(
    req.user,
    project,
    'environment.created',
    environment._id,
    `${req.user.name} created the ${environment.type} environment "${environment.name}" in "${project.name}".`
  );

  return res.status(201).json({ data: environment });
}

export async function listEnvironmentsForProject(req, res) {
  const project = await assertProjectOwnership(req.params.projectId, req.user._id);
  const environments = await Environment.find({ project: project._id }).sort({ createdAt: 1 });

  const snapshotCounts = await ConfigurationSnapshot.aggregate([
    { $match: { project: project._id } },
    { $group: { _id: '$environment', count: { $sum: 1 } } }
  ]);
  const countMap = new Map(snapshotCounts.map((item) => [String(item._id), item.count]));

  const latestReports = await DriftReport.find({ project: project._id }).sort({ createdAt: -1 });

  const data = environments.map((environment) => {
    let latestCritical = 0;
    let latestWarning = 0;
    for (const report of latestReports) {
      if (String(report.targetSnapshot?.environment ?? '') === String(environment._id)) {
        latestCritical = report.severitySummary?.critical ?? 0;
        latestWarning = report.severitySummary?.warning ?? 0;
        break;
      }
    }

    return {
      ...environment.toObject(),
      snapshotCount: countMap.get(String(environment._id)) ?? 0,
      openFindings: { critical: latestCritical, warning: latestWarning }
    };
  });

  return res.json({ data });
}

export async function getEnvironmentDetail(req, res) {
  const environment = await assertEnvironmentOwnership(req.params.id, req.user._id);

  const snapshots = await ConfigurationSnapshot.find({ environment: environment._id })
    .sort({ version: -1 })
    .limit(20);

  const deployments = await Deployment.find({
    $or: [{ sourceEnvironment: environment._id }, { targetEnvironment: environment._id }]
  })
    .sort({ createdAt: -1 })
    .limit(20);

  return res.json({
    data: { ...environment.toObject(), snapshots, deployments }
  });
}

export async function updateEnvironment(req, res) {
  const environment = await assertEnvironmentOwnership(req.params.id, req.user._id);
  const data = parseBody(environmentUpdateSchema, req.body);

  if (data.name) {
    const nameKey = normalizeKey(data.name);
    if (nameKey !== environment.nameKey) {
      const duplicate = await Environment.findOne({
        project: environment.project,
        nameKey,
        _id: { $ne: environment._id }
      }).select('_id');
      if (duplicate) {
        throw ApiError.conflict(
          'This project already has an environment with that name.',
          'DUPLICATE_ENVIRONMENT_NAME'
        );
      }
    }
    environment.name = data.name;
    environment.nameKey = nameKey;
  }

  if (data.type !== undefined) environment.type = data.type;
  if (data.description !== undefined) environment.description = data.description;
  if (data.status !== undefined) environment.status = data.status;

  await environment.save();

  await logActivity(
    req.user,
    { _id: environment.project },
    'environment.updated',
    environment._id,
    `${req.user.name} updated the environment "${environment.name}".`
  );

  return res.json({ data: environment });
}

export async function deleteEnvironment(req, res) {
  const environment = await assertEnvironmentOwnership(req.params.id, req.user._id);

  const deployments = await Deployment.countDocuments({
    $or: [{ sourceEnvironment: environment._id }, { targetEnvironment: environment._id }]
  });

  if (deployments > 0) {
    throw ApiError.conflict(
      'This environment is used by a deployment. Delete those deployments first.',
      'ENVIRONMENT_IN_USE'
    );
  }

  const snapshotIds = await ConfigurationSnapshot.find({ environment: environment._id }).distinct('_id');
  await DriftReport.deleteMany({
    $or: [{ sourceSnapshot: { $in: snapshotIds } }, { targetSnapshot: { $in: snapshotIds } }]
  });
  await ConfigurationSnapshot.deleteMany({ environment: environment._id });
  await Environment.deleteOne({ _id: environment._id });

  await logActivity(
    req.user,
    { _id: environment.project },
    'environment.deleted',
    environment._id,
    `${req.user.name} deleted the environment "${environment.name}" and ${snapshotIds.length} snapshots.`
  );

  return res.json({ data: { deleted: true, removedSnapshots: snapshotIds.length } });
}

export const environmentController = {
  createEnvironment,
  listEnvironmentsForProject,
  getEnvironmentDetail,
  updateEnvironment,
  deleteEnvironment
};
