import mongoose from 'mongoose';

export const ACTIVITY_ACTIONS = [
  'issue.created',
  'issue.title_changed',
  'issue.description_changed',
  'issue.status_changed',
  'issue.priority_changed',
  'issue.assignee_changed',
  'issue.labels_changed',
  'issue.project_changed',
  'comment.created',
];

const activitySchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: [true, 'Workspace ID is required'],
      index: true,
    },
    issueId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Issue',
      required: [true, 'Issue ID is required'],
      index: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    action: {
      type: String,
      required: [true, 'Activity action is required'],
      enum: {
        values: ACTIVITY_ACTIONS,
        message: '{VALUE} is not a valid activity action',
      },
    },
    changes: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false }, // append-only immutable timeline
    toJSON: {
      transform: (doc, ret) => {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

activitySchema.index({ issueId: 1, createdAt: 1 });
activitySchema.index({ workspaceId: 1, createdAt: -1 });

export const Activity = mongoose.model('Activity', activitySchema);
export default Activity;
