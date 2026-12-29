import mongoose from 'mongoose';

export const DEFAULT_POLICY = {
  requiredKeys: ['NODE_ENV', 'API_VERSION', 'RATE_LIMIT', 'TIMEOUT_MS'],
  rules: [
    { key: 'AUTH_REQUIRED', environmentTypes: ['production'], mustEqual: true },
    { key: 'NODE_ENV', environmentTypes: ['production'], mustEqual: 'production' },
    { key: 'API_VERSION', environmentTypes: ['production'], minVersion: 'v2' }
  ],
  scoreThresholds: { ready: 90, needsReview: 75 }
};

const policyRuleSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true },
    environmentTypes: { type: [String], default: () => ['production'] },
    mustEqual: { type: mongoose.Schema.Types.Mixed },
    minVersion: { type: String }
  },
  { _id: false }
);

const policySchema = new mongoose.Schema(
  {
    requiredKeys: { type: [String], default: () => DEFAULT_POLICY.requiredKeys },
    rules: { type: [policyRuleSchema], default: () => DEFAULT_POLICY.rules },
    scoreThresholds: {
      type: new mongoose.Schema(
        {
          ready: { type: Number, default: 90 },
          needsReview: { type: Number, default: 75 }
        },
        { _id: false }
      ),
      default: () => ({ ready: 90, needsReview: 75 })
    }
  },
  { _id: false }
);

const projectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'name is required'],
      trim: true,
      minlength: [1, 'name cannot be empty'],
      maxlength: [80, 'name cannot exceed 80 characters']
    },
    nameKey: { type: String, required: true },
    description: { type: String, trim: true, maxlength: [500, 'description cannot exceed 500 characters'] },
    projectType: {
      type: String,
      enum: ['service', 'web', 'worker', 'library', 'other'],
      default: 'service'
    },
    repositoryUrl: {
      type: String,
      trim: true,
      match: [/^https?:\/\/.+/, 'repositoryUrl must start with http:// or https://']
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'owner is required'],
      index: true
    },
    policy: { type: policySchema, default: () => ({}) }
  },
  {
    timestamps: true,
    autoCreate: false,
    autoIndex: false
  }
);

projectSchema.add({
  seedKey: { type: String, sparse: true }
});

projectSchema.index({ nameKey: 1, owner: 1 }, { unique: true, name: 'owner_namekey_unique' });
projectSchema.index({ owner: 1, createdAt: -1 }, { name: 'owner_created' });
projectSchema.index({ seedKey: 1 }, { unique: true, sparse: true, name: 'seedkey_unique' });

export const Project = mongoose.model('Project', projectSchema);
