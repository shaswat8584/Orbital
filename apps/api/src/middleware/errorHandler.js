import { env } from '../config/env.js';

export function notFoundHandler(req, res, _next) {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Endpoint '${req.method} ${req.originalUrl}' not found`,
      details: [],
    },
  });
}

export function errorHandler(err, req, res, _next) {
  if (err.name !== 'ZodError') {
    console.error('API Error:', err);
  }
  if (err.name === 'ZodError') {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: err.errors?.[0]?.message || 'Validation failed',
        details: err.errors || [],
      },
    });
  }

  if (err.name === 'PrismaClientValidationError') {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request parameters',
        details: [],
      },
    });
  }

  if (err.code === 'P2034') {
    return res.status(409).json({
      error: {
        code: 'WRITE_CONFLICT',
        message: 'Another change was saved at the same time. Refresh and try again.',
        details: [],
      },
    });
  }

  if (err.code === 'P2002') {
    return res.status(409).json({
      error: {
        code: 'CONFLICT',
        message: 'A record with this value already exists',
        details: [],
      },
    });
  }

  if (err.code === 'P2023') {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid identifier format',
        details: [],
      },
    });
  }

  if (err.code === 'P2025') {
    return res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'The requested resource was not found',
        details: [],
      },
    });
  }

  const statusCode = err.statusCode || (res.statusCode >= 400 ? res.statusCode : 500);

  const errorResponse = {
    error: {
      code: err.code || (statusCode === 500 ? 'INTERNAL_SERVER_ERROR' : 'ERROR'),
      message:
        statusCode === 500 && env.NODE_ENV === 'production'
          ? 'An unexpected error occurred'
          : err.message || 'An unexpected error occurred',
      details: err.details || [],
    },
  };

  if (env.NODE_ENV === 'development' && statusCode === 500) {
    errorResponse.error.stack = err.stack;
  }

  res.status(statusCode).json(errorResponse);
}
