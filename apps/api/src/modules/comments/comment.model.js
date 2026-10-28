import mongoose from 'mongoose';

const commentSchema = new mongoose.Schema(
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
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Author ID is required'],
      index: true,
    },
    body: {
      type: String,
      required: [true, 'Comment body is required'],
      trim: true,
      minlength: [1, 'Comment body cannot be empty'],
      maxlength: [5000, 'Comment body cannot exceed 5000 characters'],
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        ret.id = ret._id.toString();
        // If soft-deleted, never expose original body
        if (ret.deletedAt) {
          ret.body = '[This comment has been deleted]';
          ret.isDeleted = true;
        } else {
          ret.isDeleted = false;
        }
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

commentSchema.index({ issueId: 1, createdAt: 1 });
commentSchema.index({ workspaceId: 1, authorId: 1, createdAt: -1 });

export const Comment = mongoose.model('Comment', commentSchema);
export default Comment;
