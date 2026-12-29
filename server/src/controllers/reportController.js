import { DriftReport } from '../models/DriftReport.js';
import { Deployment } from '../models/Deployment.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { Project } from '../models/Project.js';
import { Environment } from '../models/Environment.js';
import { ConfigurationSnapshot } from '../models/ConfigurationSnapshot.js';
import { ApiError } from '../utils/ApiError.js';
import { parseQuery, listQuerySchema } from '../validators/index.js';
import { paginationMeta } from '../utils/params.js';
import { isMaskedValue } from '../services/masking.js';

const REPORT_TYPES = ['comparison', 'drift', 'readiness', 'history', 'activity'];

function csvEscape(value) {
  let text;
  if (value === null || value === undefined) {
    text = '';
  } else if (typeof value === 'object') {
    text = isMaskedValue(value) ? '••••••' : JSON.stringify(value);
  } else {
    text = String(value);
  }

  if (/^[=+\-@]/.test(text)) {
    text = `'${text}`;
  }

  if (/[",\n\r]/.test(text)) {
    text = `"${text.replace(/"/g, '""')}"`;
  }

  return text;
}

function toCsv(rows) {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const lines = [headers.map(csvEscape).join(',')];
  for (const row of rows) {
    lines.push(headers.map((header) => csvEscape(row[header])).join(','));
  }
  return lines.join('\r\n');
}

function assertOwnedProject(projectId, userId) {
  return Project.findOne({ _id: projectId, owner: userId }).then((project) => {
    if (!project) throw ApiError.notFound('Project not found.');
    return project;
  });
}

export async function listReports(req, res) {
  const project = await assertOwnedProject(req.params.projectId, req.user._id);
  const query = parseQuery(listQuerySchema, req.query);
  const type = query.reportType ?? 'comparison';

  if (!REPORT_TYPES.includes(type)) {
    throw ApiError.badRequest(
      `type must be one of ${REPORT_TYPES.join(', ')}.`
    );
  }

  const base = { project: project._id };
  let rows = [];

  if (type === 'comparison' || type === 'drift') {
    const reports = await DriftReport.find(base).sort({ createdAt: -1 });
    rows = reports.map((report) => ({
      reportId: String(report._id),
      type: 'drift',
      riskScore: report.riskScore,
      critical: report.severitySummary?.critical ?? 0,
      warning: report.severitySummary?.warning ?? 0,
      informational: report.severitySummary?.informational ?? 0,
      expected: report.severitySummary?.expected ?? 0,
      generatedAt: report.createdAt?.toISOString() ?? ''
    }));
  } else if (type === 'readiness') {
    const deployments = await Deployment.find(base).sort({ createdAt: -1 });
    rows = deployments.map((deployment) => ({
      deploymentId: String(deployment._id),
      type: 'readiness',
      readinessScore: deployment.readinessScore,
      status: deployment.status,
      band: deployment.scoreBreakdown?.band ?? '',
      generatedAt: deployment.createdAt?.toISOString() ?? ''
    }));
  } else if (type === 'history') {
    const deployments = await Deployment.find(base).sort({ createdAt: 1 });
    rows = deployments.map((deployment) => ({
      deploymentId: String(deployment._id),
      type: 'history',
      status: deployment.status,
      readinessScore: deployment.readinessScore,
      overrideReason: deployment.overrideReason ?? '',
      generatedAt: deployment.createdAt?.toISOString() ?? ''
    }));
  } else {
    const logs = await ActivityLog.find({ project: project._id }).sort({ timestamp: -1 }).limit(500);
    rows = logs.map((log) => ({
      type: 'activity',
      action: log.action,
      description: log.description,
      generatedAt: log.timestamp?.toISOString() ?? ''
    }));
  }

  if (req.query.format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${project.name.replace(/[^a-z0-9-]/gi, '-')}-${type}-report.csv"`
    );
    return res.send(rows.length > 0 ? toCsv(rows) : 'type,generatedAt\r\n');
  }

  return res.json({ data: rows, type, project: { id: project._id, name: project.name } });
}

export async function getReportDetail(req, res) {
  const report = await DriftReport.findById(req.params.id);
  if (!report) throw ApiError.notFound('Report not found.');
  const project = await Project.findOne({ _id: report.project, owner: req.user._id });
  if (!project) throw ApiError.notFound('Report not found.');

  const [sourceSnapshot, targetSnapshot] = await Promise.all([
    ConfigurationSnapshot.findById(report.sourceSnapshot).select('version createdAt environment'),
    ConfigurationSnapshot.findById(report.targetSnapshot).select('version createdAt environment')
  ]);

  const [sourceEnvironment, targetEnvironment] = await Promise.all([
    sourceSnapshot
      ? Environment.findById(sourceSnapshot.environment).select('name type')
      : Promise.resolve(null),
    targetSnapshot
      ? Environment.findById(targetSnapshot.environment).select('name type')
      : Promise.resolve(null)
  ]);

  return res.json({
    data: {
      ...report.toObject(),
      project: { id: project._id, name: project.name },
      sourceSnapshot,
      targetSnapshot,
      sourceEnvironment,
      targetEnvironment,
      generatedAt: report.createdAt
    }
  });
}

export const reportController = { listReports, getReportDetail };
