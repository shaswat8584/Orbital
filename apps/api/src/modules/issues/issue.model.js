import mongoose from 'mongoose';
import { STATUS_CATEGORIES } from '../teams/team.model.js';

export const PRIORITY_VALUES = ['urgent', 'high', 'medium', 'low', 'none'];

const issueSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: [true, 'Workspace ID is required'],
      index: true,
    },
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      required: [true, 'Team ID is required'],
      index: true,
    },
    sequence: {
      type: Number,
      required: [true, 'Sequence number is required'],
      min: 1,
      immutable: true,
    },
    identifier: {
      type: String,
      required: [true, 'Issue identifier is required'],
      trim: true,
      uppercase: true,
      immutable: true,
    },
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minlength: [1, 'Title cannot be empty'],
      maxlength: [250, 'Title cannot exceed 250 characters'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      required: [true, 'Status is required'],
      trim: true,
    },
    statusCategory: {
      type: String,
      required: [true, 'Status category is required'],
      enum: {
        values: STATUS_CATEGORIES,
        message: '{VALUE} is not a valid status category',
      },
      index: true,
    },
    priority: {
      type: String,
      required: [true, 'Priority is required'],
      enum: {
        values: PRIORITY_VALUES,
        message: '{VALUE} is not a valid priority',
      },
      default: 'none',
      index: true,
    },
    creatorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Creator ID is required'],
      index: true,
    },
    assigneeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
      index: true,
    },
    labelIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Label',
      },
    ],
    dueDate: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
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

// Indexes
issueSchema.index({ teamId: 1, sequence: 1 }, { unique: true });
issueSchema.index({ teamId: 1, identifier: 1 }, { unique: true });
issueSchema.index({ workspaceId: 1, teamId: 1, statusCategory: 1, updatedAt: -1 });
issueSchema.index({ workspaceId: 1, assigneeId: 1, statusCategory: 1 });
issueSchema.index({ workspaceId: 1, projectId: 1 });
issueSchema.index({ workspaceId: 1, priority: 1, updatedAt: -1 });
issueSchema.index({ workspaceId: 1, createdAt: -1 });


export const Issue = mongoose.model('Issue', issueSchema);
