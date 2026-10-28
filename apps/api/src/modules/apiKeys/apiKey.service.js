import crypto from 'crypto';
import { ApiKey } from './apiKey.model.js';
import { User } from '../users/user.model.js';

export async function createApiKey({ userId, name, expiresInDays }) {
  if (!name || typeof name !== 'string' || !name.trim()) {
    const error = new Error('API key name is required');
    error.statusCode = 400;
    error.code = 'VALIDATION_ERROR';
    throw error;
  }

  // Generate secure token: orb_<32 base64url characters>
  const randomBytes = crypto.randomBytes(24).toString('base64url');
  const rawKey = `orb_${randomBytes}`;
  const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
  const keyPrefix = `orb_${rawKey.slice(4, 8)}...${rawKey.slice(-4)}`;

  let expiresAt = null;
  if (expiresInDays && Number(expiresInDays) > 0) {
    expiresAt = new Date(Date.now() + Number(expiresInDays) * 24 * 60 * 60 * 1000);
  }

  const apiKey = await ApiKey.create({
    userId,
    name: name.trim(),
    keyHash,
    keyPrefix,
    expiresAt,
  });

  return {
    apiKey: apiKey.toJSON(),
    rawKey,
  };
}

export async function listUserApiKeys(userId) {
  const keys = await ApiKey.find({ userId }).sort({ createdAt: -1 });
  return keys.map((k) => k.toJSON());
}

export async function revokeApiKey(userId, apiKeyId) {
  const key = await ApiKey.findOneAndDelete({ _id: apiKeyId, userId });
  if (!key) {
    const error = new Error('API key not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }
  return { success: true };
}

export async function validateApiKey(rawKey) {
  if (!rawKey || typeof rawKey !== 'string' || !rawKey.startsWith('orb_')) {
    return null;
  }

  const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
  const apiKey = await ApiKey.findOne({ keyHash });
  if (!apiKey) {
    return null;
  }

  if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
    return null;
  }

  // Update last used timestamp in the background
  apiKey.lastUsedAt = new Date();
  await apiKey.save().catch((err) => {
    console.error('Failed to update apiKey.lastUsedAt:', err);
  });

  const user = await User.findById(apiKey.userId);
  if (!user) {
    return null;
  }

  return {
    user,
    apiKey,
  };
}

