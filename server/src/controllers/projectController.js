import { Project } from '../models/Project.js';
import { Environment } from '../models/Environment.js';
import { ConfigurationSnapshot } from '../models/ConfigurationSnapshot.js';
import { DriftReport } from '../models/DriftReport.js';
import { Deployment } from '../models/Deployment.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { ApiError } from '../utils/ApiError.js';
import { parseBody, parseQuery, projectCreateSchema, projectUpdateSchema, policyUpdateSchema, listQuerySchema } from '../validators/index.js';
import { paginationMeta, searchRegex, normalizeKey } from '../utils/params.js';
import { DEFAULT_POLICY } from '../models/Project.js';

async function assertOwnership(projectId, userId) {
  const project = await Project.findById(projectId);
  if (!project) {
    throw ApiError.notFound('Project not found.');
  }
  if (String(project.owner) !== String(userId)) {
    throw ApiError.notFound('Project not found.');
  }
  return project;
}

async function logActivity(user, project, action, entityType, entityId, description) {
  await ActivityLog.create({
    user: user._id,
    project: project ? project._id : null,
    action,
    entityType,
    entityId,
    description,
    timestamp: new Date()
  });
}

export async function createProject(req, res) {
  const data = parseBody(projectCreateSchema, req.body);
  const nameKey = normalizeKey(data.name);

  const duplicate = await Project.findOne({ owner: req.user._id, nameKey }).select('_id');
  if (duplicate) {
    throw ApiError.conflict('You already have a project with that name.', 'DUPLICATE_PROJECT_NAME');
  }

  const project = await Project.create({
    name: data.name,
    nameKey,
    description: data.description,
    projectType: data.projectType ?? 'service',
    repositoryUrl: data.repositoryUrl || undefined,
    owner: req.user._id,
    policy: {
      requiredKeys: DEFAULT_POLICY.requiredKeys,
      rules: DEFAULT_POLICY.rules,
      scoreThresholds: DEFAULT_POLICY.scoreThresholds
    }
  });

  await logActivity(
    req.user,
    project,
    'project.created',
    'project',
    project._id,
    `${req.user.name} created the project "${project.name}".`
  );

  return res.status(201).json({ data: project });
}

export async function listProjects(req, res) {
  const query = parseQuery(listQuerySchema, req.query);
  const { page, limit } = query;
  const filter = { owner: req.user._id };

  if (query.search) {
    filter.name = searchRegex(query.search);
  }

  const [projects, total] = await Promise.all([
    Project.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Project.countDocuments(filter)
  ]);

  return res.json({ data: projects, ...paginationMeta(page, limit, total) });
}

export async function getProject(req, res) {
  const project = await assertOwnership(req.params.id, req.user._id);
  const environmentCount = await Environment.countDocuments({ project: project._id });
  const snapshotCount = await ConfigurationSnapshot.countDocuments({ project: project._id });
  const openFindings = await countOpenFindings(project._id);

  return res.json({
    data: {
      ...project.toObject(),
      stats: { environmentCount, snapshotCount, openFindings }
    }
  });
}

async function countOpenFindings(projectId) {
  const reports = await DriftReport.find({ project: projectId }).sort({ createdAt: -1 }).limit(50);
  let critical = 0;
  let warning = 0;
  for (const report of reports) {
    critical += report.severitySummary?.critical ?? 0;
    warning += report.severitySummary?.warning ?? 0;
  }
  return { critical, warning };
}

export async function updateProject(req, res) {
  const project = await assertOwnership(req.params.id, req.user._id);
  const data = parseBody(projectUpdateSchema, req.body);

  if (data.name && normalizeKey(data.name) !== project.nameKey) {
    const duplicate = await Project.findOne({
      owner: req.user._id,
      nameKey: normalizeKey(data.name),
      _id: { $ne: project._id }
    }).select('_id');
    if (duplicate) {
      throw ApiError.conflict('You already have a project with that name.', 'DUPLICATE_PROJECT_NAME');
    }
    project.name = data.name;
    project.nameKey = normalizeKey(data.name);
  }

  if (data.description !== undefined) project.description = data.description;
  if (data.projectType !== undefined) project.projectType = data.projectType;
  if (data.repositoryUrl !== undefined) project.repositoryUrl = data.repositoryUrl || undefined;

  await project.save();
  await logActivity(
    req.user,
    project,
    'project.updated',
    'project',
    project._id,
    `${req.user.name} updated the project "${project.name}".`
  );

  return res.json({ data: project });
}

export async function updatePolicy(req, res) {
  const project = await assertOwnership(req.params.id, req.user._id);
  const data = parseBody(policyUpdateSchema, req.body);

  project.policy = {
    ...project.policy.toObject(),
    ...data
  };
  await project.save();

  await logActivity(
    req.user,
    project,
    'project.policy_updated',
    'project',
    project._id,
    `${req.user.name} updated the drift policy for "${project.name}".`
  );

  return res.json({ data: project });
}

export async function deleteProject(req, res) {
  const project = await assertOwnership(req.params.id, req.user._id);

  const snapshotIds = await ConfigurationSnapshot.find({ project: project._id }).distinct('_id');

  const deployedSnapshotCount = await Deployment.countDocuments({
    snapshot: { $in: snapshotIds },
    status: { $in: ['Approved', 'Deployed'] }
  });

  if (deployedSnapshotCount > 0) {
    throw ApiError.conflict(
      'This project has an approved or deployed release. Close those deployments before deleting it.',
      'PROJECT_HAS_RELEASES'
    );
  }

  const counts = {
    deployments: await Deployment.countDocuments({ project: project._id }),
    driftReports: await DriftReport.countDocuments({ project: project._id }),
    snapshots: snapshotIds.length,
    environments: await Environment.countDocuments({ project: project._id })
  };

  await Deployment.deleteMany({ project: project._id });
  await DriftReport.deleteMany({ project: project._id });
  await ConfigurationSnapshot.deleteMany({ project: project._id });
  await Environment.deleteMany({ project: project._id });
  await ActivityLog.updateMany({ project: project._id }, { $set: { project: null } });
  await Project.deleteOne({ _id: project._id });

  await logActivity(
    req.user,
    null,
    'project.deleted',
    'project',
    project._id,
    `${req.user.name} deleted the project "${project.name}" with ${counts.environments} environments and ${counts.snapshots} snapshots.`
  );

  return res.json({ data: { deleted: true, removed: counts } });
}

export const projectController = {
  createProject,
  listProjects,
  getProject,
  updateProject,
  updatePolicy,
  deleteProject
};
