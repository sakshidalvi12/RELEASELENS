import mongoose from 'mongoose';

export const DEPLOYMENT_STATUSES = [
  'Pending',
  'Ready for Review',
  'Approved',
  'Deployed',
  'Failed',
  'Rolled Back'
];

const checklistItemSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    title: { type: String, required: true, trim: true },
    kind: { type: String, enum: ['auto', 'manual'], default: 'manual' },
    completed: { type: Boolean, default: false },
    completedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    completedAt: { type: Date }
  },
  { _id: false }
);

const scoreBreakdownSchema = new mongoose.Schema(
  {
    start: { type: Number, default: 100 },
    criticalDeduction: { type: Number, default: 0 },
    warningDeduction: { type: Number, default: 0 },
    checklistDeduction: { type: Number, default: 0 },
    criticalCapApplied: { type: Boolean, default: false },
    band: { type: String }
  },
  { _id: false }
);

const deploymentSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'project is required']
    },
    sourceEnvironment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Environment',
      required: [true, 'sourceEnvironment is required']
    },
    targetEnvironment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Environment',
      required: [true, 'targetEnvironment is required']
    },
    snapshot: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ConfigurationSnapshot',
      required: [true, 'snapshot is required']
    },
    driftReport: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DriftReport'
    },
    readinessScore: { type: Number, default: 0, min: 0, max: 100 },
    scoreBreakdown: { type: scoreBreakdownSchema, default: () => ({}) },
    status: {
      type: String,
      enum: DEPLOYMENT_STATUSES,
      default: 'Pending',
      required: true
    },
    checklist: { type: [checklistItemSchema], default: [] },
    overrideReason: { type: String, trim: true, maxlength: [500, 'overrideReason cannot exceed 500 characters'] },
    notes: { type: String, trim: true, maxlength: [1000, 'notes cannot exceed 1000 characters'] },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    stale: { type: Boolean, default: false }
  },
  {
    timestamps: true,
    autoCreate: false,
    autoIndex: false
  }
);

deploymentSchema.index({ project: 1, createdAt: -1 }, { name: 'project_created' });
deploymentSchema.index({ project: 1, status: 1 }, { name: 'project_status' });
deploymentSchema.index({ status: 1 }, { name: 'status' });

export const Deployment = mongoose.model('Deployment', deploymentSchema);
