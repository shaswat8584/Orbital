import * as apiKeyService from './apiKey.service.js';

export async function listApiKeys(req, res, next) {
  try {
    const keys = await apiKeyService.listUserApiKeys(req.user._id);
    res.json({
      data: keys,
    });
  } catch (err) {
    next(err);
  }
}

export async function createApiKey(req, res, next) {
  try {
    const { name, expiresInDays } = req.body;
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Key name is required',
          details: [{ field: 'name', message: 'Key name cannot be empty' }],
        },
      });
    }

    const result = await apiKeyService.createApiKey({
      userId: req.user._id,
      name,
      expiresInDays,
    });

    res.status(201).json({
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function revokeApiKey(req, res, next) {
  try {
    await apiKeyService.revokeApiKey(req.user._id, req.params.id);
    res.json({
      data: { success: true, message: 'API key revoked successfully' },
    });
  } catch (err) {
    next(err);
  }
}

