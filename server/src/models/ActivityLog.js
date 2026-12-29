import mongoose from 'mongoose';

const activityLogSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'user is required']
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project'
    },
    action: { type: String, required: true },
    entityType: { type: String },
    entityId: { type: mongoose.Schema.Types.ObjectId },
    description: { type: String, required: true },
    timestamp: { type: Date, default: Date.now }
  },
  {
    timestamps: false,
    autoCreate: false,
    autoIndex: false
  }
);

activityLogSchema.index({ project: 1, timestamp: -1 }, { name: 'project_timestamp' });
activityLogSchema.index({ user: 1 }, { name: 'user' });
activityLogSchema.index({ timestamp: -1 }, { name: 'timestamp' });

export const ActivityLog = mongoose.model('ActivityLog', activityLogSchema);
