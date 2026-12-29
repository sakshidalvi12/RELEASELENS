import { Project } from '../models/Project.js';
import { Environment } from '../models/Environment.js';
import { ConfigurationSnapshot } from '../models/ConfigurationSnapshot.js';
import { DriftReport } from '../models/DriftReport.js';
import { Deployment } from '../models/Deployment.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { ApiError } from '../utils/ApiError.js';
import { paginationMeta } from '../utils/params.js';
import { isActiveStatus } from '../services/deploymentStatus.js';
import { bandFor } from '../services/readinessScore.js';

async function ownedProjects(userId) {
  return Project.find({ owner: userId }).select('_id name createdAt');
}

function daysAgo(days) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

export async function overview(req, res) {
  const projects = await ownedProjects(req.user._id);
  const projectIds = projects.map((project) => project._id);

  const [
    environmentCount,
    snapshotCount,
    openCritical,
    openWarning,
    activeDeployments,
    deployments
  ] = await Promise.all([
    Environment.countDocuments({ project: { $in: projectIds } }),
    ConfigurationSnapshot.countDocuments({ project: { $in: projectIds } }),
    DriftReport.aggregate([
      { $match: { project: { $in: projectIds } } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$targetSnapshot',
          critical: { $first: '$severitySummary.critical' },
          warning: { $first: '$severitySummary.warning' }
        }
      },
      { $group: { _id: null, total: { $sum: '$critical' } } }
    ]),
    DriftReport.aggregate([
      { $match: { project: { $in: projectIds } } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$targetSnapshot',
          critical: { $first: '$severitySummary.critical' },
          warning: { $first: '$severitySummary.warning' }
        }
      },
      { $group: { _id: null, total: { $sum: '$warning' } } }
    ]),
    Deployment.countDocuments({ project: { $in: projectIds }, status: { $in: isActiveStatusList() } }),
    Deployment.find({ project: { $in: projectIds } }).select('readinessScore status')
  ]);

  const averageReadiness =
    deployments.length > 0
      ? Math.round(
          deployments.reduce((sum, deployment) => sum + deployment.readinessScore, 0) /
            deployments.length
        )
      : null;

  return res.json({
    data: {
      projects: projects.length,
      environments: environmentCount,
      snapshots: snapshotCount,
      openFindings: {
        critical: openCritical[0]?.total ?? 0,
        warning: openWarning[0]?.total ?? 0
      },
      activeDeployments,
      averageReadiness,
      generatedAt: new Date()
    }
  });
}

function isActiveStatusList() {
  return ['Pending', 'Ready for Review', 'Approved'];
}

export async function activity(req, res) {
  const projects = await ownedProjects(req.user._id);
  const projectIds = projects.map((project) => project._id);

  const logs = await ActivityLog.find({
    $or: [{ project: { $in: projectIds } }, { user: req.user._id, project: null }]
  })
    .sort({ timestamp: -1 })
    .limit(20)
    .populate({ path: 'user', select: 'name' })
    .populate({ path: 'project', select: 'name' });

  return res.json({ data: logs });
}

export async function analytics(req, res) {
  const projects = await ownedProjects(req.user._id);
  const projectIds = projects.map((project) => project._id);

  const since = daysAgo(30);
  const reports = await DriftReport.find({ project: { $in: projectIds }, createdAt: { $gte: since } })
    .sort({ createdAt: 1 })
    .select('severitySummary createdAt project');

  const byDay = new Map();
  for (const report of reports) {
    const day = report.createdAt.toISOString().slice(0, 10);
    const entry = byDay.get(day) ?? { day, critical: 0, warning: 0, informational: 0, expected: 0 };
    entry.critical += report.severitySummary?.critical ?? 0;
    entry.warning += report.severitySummary?.warning ?? 0;
    entry.informational += report.severitySummary?.informational ?? 0;
    entry.expected += report.severitySummary?.expected ?? 0;
    byDay.set(day, entry);
  }

  const deployments = await Deployment.find({ project: { $in: projectIds } })
    .select('status readinessScore createdAt project sourceEnvironment targetEnvironment');

  const statusCounts = deployments.reduce((acc, deployment) => {
    acc[deployment.status] = (acc[deployment.status] ?? 0) + 1;
    return acc;
  }, {});

  const environments = await Environment.find({ project: { $in: projectIds } }).select(
    'name type project'
  );
  const environmentHealth = environments.map((environment) => {
    const related = deployments.filter(
      (deployment) =>
        String(deployment.targetEnvironment) === String(environment._id)
    );
    const avg = related.length
      ? Math.round(
          related.reduce((sum, deployment) => sum + deployment.readinessScore, 0) /
            related.length
        )
      : null;
    return {
      environmentId: environment._id,
      name: environment.name,
      type: environment.type,
      projectId: environment.project,
      averageReadiness: avg,
      band: avg === null ? 'No releases yet' : bandFor(avg)
    };
  });

  const projectRisk = projects.map((project) => {
    const projectDeployments = deployments.filter(
      (deployment) => String(deployment.project) === String(project._id)
    );
    const avg = projectDeployments.length
      ? Math.round(
          projectDeployments.reduce((sum, deployment) => sum + deployment.readinessScore, 0) /
            projectDeployments.length
        )
      : null;
    return {
      projectId: project._id,
      name: project.name,
      averageReadiness: avg,
      band: avg === null ? 'No releases yet' : bandFor(avg)
    };
  });

  return res.json({
    data: {
      windowDays: 30,
      driftTrend: Array.from(byDay.values()).sort((a, b) => a.day.localeCompare(b.day)),
      deploymentActivity: statusCounts,
      environmentHealth,
      projectRisk
    }
  });
}

export const dashboardController = { overview, activity, analytics };
