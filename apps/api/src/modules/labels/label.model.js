import mongoose from 'mongoose';

export const LABEL_COLORS = [
  '#8B7CFF', // Purple (Default Accent)
  '#3FB950', // Green
  '#F0883E', // Orange
  '#E3B341', // Yellow
  '#F85149', // Red
  '#58A6FF', // Blue
  '#DB61A2', // Pink
  '#8B949E', // Gray
];

const labelSchema = new mongoose.Schema(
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
      default: null,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Label name is required'],
      trim: true,
      minlength: [1, 'Label name cannot be empty'],
      maxlength: [50, 'Label name cannot exceed 50 characters'],
    },
    color: {
      type: String,
      required: [true, 'Color is required'],
      trim: true,
      default: '#8B7CFF',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Creator is required'],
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

// Compound index for uniqueness within scope (workspace-wide or team-specific)
labelSchema.index({ workspaceId: 1, teamId: 1, name: 1 }, { unique: true });

export const Label = mongoose.model('Label', labelSchema);
export default Label;
