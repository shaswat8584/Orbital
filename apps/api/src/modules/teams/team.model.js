import mongoose from 'mongoose';

export const STATUS_CATEGORIES = ['backlog', 'unstarted', 'started', 'completed', 'canceled'];

export const DEFAULT_TEAM_STATUSES = [
  { name: 'Backlog', category: 'backlog', position: 0 },
  { name: 'Todo', category: 'unstarted', position: 1 },
  { name: 'In Progress', category: 'started', position: 2 },
  { name: 'Done', category: 'completed', position: 3 },
  { name: 'Canceled', category: 'canceled', position: 4 },
];

const teamStatusSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Status name is required'],
      trim: true,
      maxlength: [50, 'Status name cannot exceed 50 characters'],
    },
    category: {
      type: String,
      required: [true, 'Status category is required'],
      enum: {
        values: STATUS_CATEGORIES,
        message: '{VALUE} is not a valid status category',
      },
    },
    position: {
      type: Number,
      required: true,
      default: 0,
    },
  },
  { _id: true }
);

const teamSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: [true, 'Workspace ID is required'],
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Team name is required'],
      trim: true,
      minlength: [2, 'Team name must be at least 2 characters long'],
      maxlength: [80, 'Team name cannot exceed 80 characters'],
    },
    key: {
      type: String,
      required: [true, 'Team key is required'],
      trim: true,
      uppercase: true,
      match: [/^[A-Z][A-Z0-9]{1,5}$/, 'Team key must be 2-6 uppercase letters or numbers starting with a letter'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },
    issueCounter: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    statuses: {
      type: [teamStatusSchema],
      default: () => DEFAULT_TEAM_STATUSES.map((s) => ({ ...s })),
      validate: [
        (val) => val && val.length > 0,
        'Team must have at least one workflow status',
      ],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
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

// Unique team key per workspace
teamSchema.index({ workspaceId: 1, key: 1 }, { unique: true });
teamSchema.index({ workspaceId: 1, createdAt: 1 });

export const Team = mongoose.model('Team', teamSchema);
