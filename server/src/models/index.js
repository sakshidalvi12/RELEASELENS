import mongoose from 'mongoose';
import { User } from './User.js';
import { Project } from './Project.js';
import { Environment } from './Environment.js';
import { ConfigurationSnapshot } from './ConfigurationSnapshot.js';
import { DriftReport } from './DriftReport.js';
import { Deployment } from './Deployment.js';
import { ActivityLog } from './ActivityLog.js';

export const models = {
  User,
  Project,
  Environment,
  ConfigurationSnapshot,
  DriftReport,
  Deployment,
  ActivityLog
};

export const modelList = Object.values(models);

export { User, Project, Environment, ConfigurationSnapshot, DriftReport, Deployment, ActivityLog };
