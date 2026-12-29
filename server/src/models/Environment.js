import mongoose from 'mongoose';

const environmentSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'project is required']
    },
    name: {
      type: String,
      required: [true, 'name is required'],
      trim: true,
      minlength: [1, 'name cannot be empty'],
      maxlength: [60, 'name cannot exceed 60 characters']
    },
    nameKey: {
      type: String,
      required: true
    },
    type: {
      type: String,
      enum: ['development', 'staging', 'production', 'custom'],
      default: 'development'
    },
    description: {
      type: String,
      trim: true,
      maxlength: [300, 'description cannot exceed 300 characters']
    },
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active'
    }
  },
  {
    timestamps: true,
    autoCreate: false,
    autoIndex: false
  }
);

environmentSchema.index({ project: 1, nameKey: 1 }, { unique: true, name: 'project_namekey_unique' });
environmentSchema.index({ project: 1, createdAt: -1 }, { name: 'project_created' });

export const Environment = mongoose.model('Environment', environmentSchema);
