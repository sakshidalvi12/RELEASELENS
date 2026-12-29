import mongoose from 'mongoose';

const differenceSchema = new mongoose.Schema(
  {
    path: { type: String, required: true },
    changeType: {
      type: String,
      enum: ['added', 'removed', 'modified', 'unchanged'],
      required: true
    },
    sourceValue: { type: mongoose.Schema.Types.Mixed },
    targetValue: { type: mongoose.Schema.Types.Mixed },
    severity: { type: String, enum: ['Critical', 'Warning', 'Informational', 'Expected'] },
    rule: { type: String },
    reason: { type: String },
    recommendation: { type: String }
  },
  { _id: false, minimize: false }
);

const driftReportSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'project is required']
    },
    sourceSnapshot: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ConfigurationSnapshot',
      required: [true, 'sourceSnapshot is required']
    },
    targetSnapshot: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ConfigurationSnapshot',
      required: [true, 'targetSnapshot is required']
    },
    differences: { type: [differenceSchema], default: [] },
    severitySummary: {
      type: new mongoose.Schema(
        {
          critical: { type: Number, default: 0 },
          warning: { type: Number, default: 0 },
          informational: { type: Number, default: 0 },
          expected: { type: Number, default: 0 }
        },
        { _id: false }
      ),
      default: () => ({ critical: 0, warning: 0, informational: 0, expected: 0 })
    },
    riskScore: { type: Number, default: 0 },
    recommendations: { type: [String], default: [] }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    autoCreate: false,
    autoIndex: false
  }
);

driftReportSchema.index({ project: 1, createdAt: -1 }, { name: 'project_created' });
driftReportSchema.index({ sourceSnapshot: 1 }, { name: 'sourcesnapshot' });
driftReportSchema.index({ targetSnapshot: 1 }, { name: 'targetsnapshot' });

export const DriftReport = mongoose.model('DriftReport', driftReportSchema);
