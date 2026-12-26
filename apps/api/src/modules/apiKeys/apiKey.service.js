import crypto from 'crypto';
import prisma from '../../database/prisma.js';
import { isValidUUID, serialize } from '../../database/utils.js';

export async function createApiKey({ userId, name, expiresInDays }) {
  if (!name || typeof name !== 'string' || !name.trim()) {
    const error = new Error('API key name is required');
    error.statusCode = 400;
    error.code = 'VALIDATION_ERROR';
    throw error;
  }

  if (name.trim().length > 100) {
    const error = new Error('API key name cannot exceed 100 characters');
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
  if (expiresInDays !== undefined && expiresInDays !== null && expiresInDays !== '') {
    const days = Number(expiresInDays);
    if (!Number.isInteger(days) || days < 1 || days > 3650) {
      const error = new Error('expiresInDays must be an integer between 1 and 3650');
      error.statusCode = 400;
      error.code = 'VALIDATION_ERROR';
      throw error;
    }
    expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  const apiKey = await prisma.apiKey.create({
    data: {
      userId,
      name: name.trim(),
      keyHash,
      keyPrefix,
      expiresAt,
    },
  });

  const serialized = serialize(apiKey);
  delete serialized.keyHash;

  return {
    apiKey: serialized,
    rawKey,
  };
}

export async function listUserApiKeys(userId) {
  const keys = await prisma.apiKey.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });
  return keys.map((k) => {
    const s = serialize(k);
    delete s.keyHash;
    return s;
  });
}

export async function revokeApiKey(userId, apiKeyId) {
  if (!isValidUUID(apiKeyId) || !isValidUUID(userId)) {
    const error = new Error('API key not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const key = await prisma.apiKey.findFirst({
    where: { id: apiKeyId, userId },
  });

  if (!key) {
    const error = new Error('API key not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  await prisma.apiKey.delete({
    where: { id: apiKeyId },
  });

  return { success: true };
}

export async function validateApiKey(rawKey) {
  if (!rawKey || typeof rawKey !== 'string' || !rawKey.startsWith('orb_')) {
    return null;
  }

  const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
  const apiKey = await prisma.apiKey.findUnique({
    where: { keyHash },
    include: {
      user: true,
    },
  });

  if (!apiKey || !apiKey.user) {
    return null;
  }

  if (apiKey.expiresAt && new Date(apiKey.expiresAt) < new Date()) {
    return null;
  }

  // Update lastUsedAt
  try {
    await prisma.apiKey.update({
      where: { id: apiKey.id },
      data: { lastUsedAt: new Date() },
    });
  } catch (err) {
    console.error('Failed to update apiKey.lastUsedAt:', err.message);
  }

  const serializedKey = serialize(apiKey);
  delete serializedKey.keyHash;

  return {
    user: serialize(apiKey.user),
    apiKey: serializedKey,
  };
}
