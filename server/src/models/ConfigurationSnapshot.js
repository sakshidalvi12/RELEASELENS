import mongoose from 'mongoose';

const configurationSnapshotSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'project is required']
    },
    environment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Environment',
      required: [true, 'environment is required']
    },
    version: {
      type: Number,
      required: [true, 'version is required'],
      min: [1, 'version must be at least 1']
    },
    description: {
      type: String,
      trim: true,
      maxlength: [300, 'description cannot exceed 300 characters']
    },
    configuration: {
      type: mongoose.Schema.Types.Mixed,
      required: [true, 'configuration is required']
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'createdBy is required']
    },
    createdAt: { type: Date, default: Date.now }
  },
  {
    timestamps: false,
    autoCreate: false,
    autoIndex: false,
    minimize: false
  }
);

configurationSnapshotSchema.index(
  { environment: 1, version: 1 },
  { unique: true, name: 'environment_version_unique' }
);
configurationSnapshotSchema.index({ project: 1, createdAt: -1 }, { name: 'project_created' });
configurationSnapshotSchema.index({ project: 1, environment: 1 }, { name: 'project_environment' });

export const ConfigurationSnapshot = mongoose.model(
  'ConfigurationSnapshot',
  configurationSnapshotSchema
);
