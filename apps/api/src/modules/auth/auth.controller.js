import { registerSchema, loginSchema, updateProfileSchema } from './auth.validation.js';
import * as authService from './auth.service.js';
import { env } from '../../config/env.js';

export async function register(req, res, next) {
  try {
    const parseResult = registerSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid registration input',
          details: parseResult.error.issues,
        },
      });
    }

    const user = await authService.registerUser(parseResult.data);

    // Establish session
    req.session.userId = user.id;

    res.status(201).json({
      data: { user },
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const parseResult = loginSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid login credentials format',
          details: parseResult.error.issues,
        },
      });
    }

    const user = await authService.loginUser(parseResult.data);

    // Regenerate session to prevent session fixation, then assign userId
    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.userId = user.id;
      res.json({
        data: { user },
      });
    });
  } catch (err) {
    next(err);
  }
}

export async function logout(req, res, next) {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie(env.SESSION_COOKIE_NAME);
    res.json({
      data: {
        message: 'Successfully logged out',
      },
    });
  });
}

export async function getMe(req, res) {
  res.json({
    data: {
      user: req.user.toJSON(),
    },
  });
}

export async function updateMe(req, res, next) {
  try {
    const parseResult = updateProfileSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid profile update input',
          details: parseResult.error.issues,
        },
      });
    }

    const user = await authService.updateUserProfile(req.user._id, parseResult.data);
    res.json({
      data: { user },
    });
  } catch (err) {
    next(err);
  }
}
