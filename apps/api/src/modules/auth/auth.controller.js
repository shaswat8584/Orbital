import { registerSchema, loginSchema, updateProfileSchema, deleteAccountSchema } from './auth.validation.js';
import * as authService from './auth.service.js';
import { deleteAccount } from './accountDeletion.service.js';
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

    const { user, requiresEmailConfirmation } = await authService.registerUser(parseResult.data);

    if (requiresEmailConfirmation) {
      return res.status(201).json({
        data: { user, requiresEmailConfirmation: true },
      });
    }

    // Establish session with regeneration to prevent session fixation
    if (req.session && req.session.regenerate) {
      return req.session.regenerate((err) => {
        if (err) return next(err);
        req.session.userId = user.id;
        res.status(201).json({
          data: { user },
        });
      });
    }

    if (req.session) {
      req.session.userId = user.id;
    }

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

    if (req.session && req.session.regenerate) {
      req.session.regenerate((err) => {
        if (err) return next(err);
        req.session.userId = user.id;
        res.json({
          data: { user },
        });
      });
    } else {
      res.json({
        data: { user },
      });
    }
  } catch (err) {
    next(err);
  }
}

export async function logout(req, res, next) {
  if (req.session && req.session.destroy) {
    const { cookie } = req.session;
    req.session.destroy((err) => {
      if (err) return next(err);
      // Browsers ignore the removal unless these match the original cookie.
      const { path, httpOnly, secure, sameSite } = cookie;
      res.clearCookie(env.SESSION_COOKIE_NAME, { path, httpOnly, secure, sameSite });
      res.json({
        data: {
          message: 'Successfully logged out',
        },
      });
    });
  } else {
    res.json({
      data: {
        message: 'Successfully logged out',
      },
    });
  }
}

export async function getMe(req, res) {
  res.json({
    data: {
      user: req.user,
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

    const userId = req.user.id || req.user._id;
    const user = await authService.updateUserProfile(userId, parseResult.data);
    res.json({
      data: { user },
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteMe(req, res, next) {
  try {
    const parseResult = deleteAccountSchema.safeParse(req.body || {});
    if (!parseResult.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Type the email address of this account to confirm.',
          details: parseResult.error.issues,
        },
      });
    }

    await deleteAccount({ userId: req.user.id, email: parseResult.data.email });

    const done = () => res.json({ data: { deleted: true } });
    if (req.session && req.session.destroy) {
      const { cookie } = req.session;
      return req.session.destroy(() => {
        const { path, httpOnly, secure, sameSite } = cookie || {};
        res.clearCookie(env.SESSION_COOKIE_NAME, { path, httpOnly, secure, sameSite });
        done();
      });
    }
    done();
  } catch (err) {
    next(err);
  }
}
