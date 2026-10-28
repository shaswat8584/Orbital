import mongoose from 'mongoose';

const apiKeySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true,
    },
    name: {
      type: String,
      required: [true, 'API key name is required'],
      trim: true,
      maxlength: [60, 'API key name cannot exceed 60 characters'],
    },
    keyHash: {
      type: String,
      required: [true, 'Key hash is required'],
      unique: true,
      index: true,
    },
    keyPrefix: {
      type: String,
      required: [true, 'Key prefix is required'],
    },
    lastUsedAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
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
        delete ret.keyHash;
        return ret;
      },
    },
  }
);

export const ApiKey = mongoose.model('ApiKey', apiKeySchema);

