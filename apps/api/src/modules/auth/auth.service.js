import prisma from '../../database/prisma.js';
import { supabaseAdmin } from '../../database/supabase.js';
import { serialize } from '../../database/utils.js';
import { isDeletedUser } from './accountDeletion.service.js';

export async function registerUser({ name, email, password }) {
  const existingUser = await prisma.user.findUnique({
    where: { email },
  });

  if (existingUser) {
    const error = new Error('An account with this email address already exists');
    error.statusCode = 409;
    error.code = 'EMAIL_ALREADY_EXISTS';
    throw error;
  }

  let supabaseUserId = null;
  let requiresEmailConfirmation = false;

  // Sign up through the normal flow so Supabase verifies the address when the project requires it.
  // Invitations are matched by email, so an unverified address must never get a session.
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin.auth.signUp({
      email,
      password,
      options: { data: { name } },
    });
    // Supabase hides existing accounts behind a user without identities.
    const hiddenConflict = data?.user && data.user.identities?.length === 0;
    if (error || !data?.user || hiddenConflict) {
      const isConflict =
        hiddenConflict || error?.status === 422 || /already|exists/i.test(error?.message || '');
      const err = new Error(
        hiddenConflict
          ? 'An account with this email address already exists'
          : error?.message || 'Failed to create authentication account'
      );
      err.statusCode = isConflict ? 409 : 502;
      err.code = isConflict ? 'EMAIL_ALREADY_EXISTS' : 'AUTH_SERVICE_ERROR';
      throw err;
    }
    supabaseUserId = data.user.id;
    requiresEmailConfirmation = !data.session;
  }

  let user;
  try {
    user = await prisma.user.create({
      data: {
        ...(supabaseUserId ? { id: supabaseUserId } : {}),
        name,
        email,
      },
    });
  } catch (err) {
    if (supabaseUserId && supabaseAdmin) {
      await supabaseAdmin.auth.admin.deleteUser(supabaseUserId).catch(() => {});
    }
    throw err;
  }

  return { user: serialize(user), requiresEmailConfirmation };
}

export async function loginUser({ email, password }) {
  // If Supabase Auth is active, attempt to authenticate
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data?.user) {
      const err = new Error(error?.message || 'Invalid email or password');
      err.statusCode = 401;
      err.code = 'INVALID_CREDENTIALS';
      throw err;
    }

    const existing = await prisma.user.findUnique({ where: { id: data.user.id } });
    if (isDeletedUser(existing)) {
      const err = new Error('This account has been deleted.');
      err.statusCode = 401;
      err.code = 'ACCOUNT_DELETED';
      throw err;
    }

    const user = await prisma.user.upsert({
      where: { id: data.user.id },
      update: { email: data.user.email },
      create: {
        id: data.user.id,
        email: data.user.email,
        name: data.user.user_metadata?.name || data.user.email.split('@')[0],
      },
    });
    const serialized = serialize(user);
    serialized.session = data.session;
    return serialized;
  }

  // Only allow passwordless fallback in test environment when Supabase is not configured
  if (process.env.NODE_ENV !== 'test') {
    const error = new Error('Authentication service unavailable');
    error.statusCode = 503;
    error.code = 'AUTH_SERVICE_UNAVAILABLE';
    throw error;
  }

  // Test fallback only when Supabase is not configured
  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user) {
    const error = new Error('Invalid email or password');
    error.statusCode = 401;
    error.code = 'INVALID_CREDENTIALS';
    throw error;
  }

  return serialize(user);
}

export async function getUserById(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  return serialize(user);
}

export async function updateUserProfile(userId, updates) {
  const data = {};
  if (updates.name !== undefined) data.name = updates.name;
  if (updates.avatarUrl !== undefined) data.avatarUrl = updates.avatarUrl;
  if (updates.preferences !== undefined) data.preferences = updates.preferences;

  const user = await prisma.user.update({
    where: { id: userId },
    data,
  });

  return serialize(user);
}

export async function syncSupabaseUser({ id, email, name, avatarUrl }) {
  const user = await prisma.user.upsert({
    where: { id },
    update: {
      email,
      ...(name ? { name } : {}),
      ...(avatarUrl ? { avatarUrl } : {}),
    },
    create: {
      id,
      email,
      name: name || email.split('@')[0],
      avatarUrl: avatarUrl || null,
    },
  });

  return serialize(user);
}
