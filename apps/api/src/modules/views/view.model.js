import mongoose from 'mongoose';

export const VIEW_SCOPES = ['issues', 'projects'];
export const VIEW_VISIBILITIES = ['private', 'workspace'];

const savedViewSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: [true, 'Workspace ID is required'],
      index: true,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner ID is required'],
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Saved view name is required'],
      trim: true,
      minlength: [1, 'Name cannot be empty'],
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    scope: {
      type: String,
      enum: {
        values: VIEW_SCOPES,
        message: '{VALUE} is not a valid view scope',
      },
      default: 'issues',
    },
    filters: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    sort: {
      type: String,
      default: '-updatedAt',
    },
    visibleColumns: {
      type: [String],
      default: [],
    },
    visibility: {
      type: String,
      enum: {
        values: VIEW_VISIBILITIES,
        message: '{VALUE} is not a valid visibility',
      },
      default: 'private',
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
savedViewSchema.index({ workspaceId: 1, ownerId: 1, scope: 1 });
savedViewSchema.index({ workspaceId: 1, visibility: 1, scope: 1 });

export const SavedView = mongoose.model('SavedView', savedViewSchema);
export default SavedView;
