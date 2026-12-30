import prisma from '../../database/prisma.js';
import { isValidUUID } from '../../database/utils.js';
import { getVisibleTeamIds } from '../../access/teamAccess.js';

export const PUSH_ELIGIBLE_TYPES = new Set(['issue.assigned', 'comment.created']);

const EXPO_PUSH_TOKEN_REGEX = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{8,128}\]$/;
const VALID_PLATFORMS = new Set(['ios', 'android']);
const EXPO_SEND_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';
const MAX_BATCH_SIZE = 100;

function validationError(message) {
  const error = new Error(message);
  error.statusCode = 400;
  error.code = 'VALIDATION_ERROR';
  return error;
}

export function isValidExpoPushToken(token) {
  return typeof token === 'string' && EXPO_PUSH_TOKEN_REGEX.test(token.trim());
}

export function isValidPlatform(platform) {
  return typeof platform === 'string' && VALID_PLATFORMS.has(platform);
}

export async function registerPushToken({ userId, token, platform }, db = prisma) {
  if (!isValidExpoPushToken(token)) {
    throw validationError('Invalid Expo push token');
  }
  if (!isValidPlatform(platform)) {
    throw validationError('Invalid platform; expected ios or android');
  }

  const normalizedToken = token.trim();
  await db.pushToken.upsert({
    where: { token: normalizedToken },
    create: { userId, token: normalizedToken, platform },
    update: { userId, platform },
  });

  return { registered: true, platform };
}

export async function unregisterPushToken({ userId, token }, db = prisma) {
  if (!isValidExpoPushToken(token)) {
    throw validationError('Invalid Expo push token');
  }

  const normalizedToken = token.trim();
  await db.pushToken.deleteMany({
    where: { token: normalizedToken, userId },
  });

  return { unregistered: true };
}

async function resolveAuthorizedIssue(notification, db) {
  const { resourceId, workspaceId, userId, type } = notification;
  if (!isValidUUID(resourceId)) return null;

  let issue = null;
  if (type === 'comment.created') {
    const comment = await db.comment.findUnique({
      where: { id: resourceId },
      select: {
        id: true,
        deletedAt: true,
        issue: { select: { id: true, workspaceId: true, teamId: true } },
      },
    });
    if (!comment || comment.deletedAt || !comment.issue) return null;
    issue = comment.issue;
  } else {
    issue = await db.issue.findUnique({
      where: { id: resourceId },
      select: { id: true, workspaceId: true, teamId: true },
    });
  }

  if (!issue || issue.workspaceId !== workspaceId) return null;

  const visibleTeamIds = await getVisibleTeamIds({ workspaceId, userId }, db);
  if (visibleTeamIds !== null && !visibleTeamIds.includes(issue.teamId)) {
    return null;
  }

  return issue;
}

async function deleteStaleRegistration(reg, db) {
  try {
    await db.pushToken.deleteMany({
      where: {
        id: reg.id,
        userId: reg.userId,
        token: reg.token,
        updatedAt: reg.updatedAt,
      },
    });
  } catch {
    // Detached cleanup must never propagate errors.
  }
}

async function fetchWithTimeout(fetchImpl, url, options, timeoutMs) {
  const controller = new globalThis.AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function sameUpdatedAt(a, b) {
  if (a instanceof Date && b instanceof Date) {
    return a.getTime() === b.getTime();
  }
  return a === b;
}

function sameRegistrationSnapshot(a, b) {
  return (
    a.id === b.id &&
    a.userId === b.userId &&
    a.token === b.token &&
    sameUpdatedAt(a.updatedAt, b.updatedAt)
  );
}

async function checkReceipts(
  pendingReceipts,
  { db, fetchImpl, timeoutMs, receiptDelayMs, schedule, maxReceiptAttempts, attempt = 1 }
) {
  try {
    const unresolved = [];

    for (let i = 0; i < pendingReceipts.length; i += MAX_BATCH_SIZE) {
      const batch = pendingReceipts.slice(i, i + MAX_BATCH_SIZE);
      const ids = batch.map((item) => item.receiptId);

      const response = await fetchWithTimeout(
        fetchImpl,
        EXPO_RECEIPTS_URL,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({ ids }),
        },
        timeoutMs
      );

      if (!response?.ok) {
        unresolved.push(...batch);
        continue;
      }
      const payload = await response.json();
      const receipts = payload?.data;
      if (!receipts || typeof receipts !== 'object') {
        unresolved.push(...batch);
        continue;
      }

      for (const item of batch) {
        const receipt = receipts[item.receiptId];
        if (!receipt) {
          unresolved.push(item);
          continue;
        }
        if (receipt.status === 'error' && receipt.details?.error === 'DeviceNotRegistered') {
          await deleteStaleRegistration(item.reg, db);
        }
      }
    }

    if (unresolved.length > 0 && attempt < maxReceiptAttempts && typeof schedule === 'function') {
      const handle = schedule(() => {
        void checkReceipts(unresolved, {
          db,
          fetchImpl,
          timeoutMs,
          receiptDelayMs,
          schedule,
          maxReceiptAttempts,
          attempt: attempt + 1,
        });
      }, receiptDelayMs);
      if (handle && typeof handle.unref === 'function') {
        handle.unref();
      }
    }
  } catch {
    // Best-effort receipt check; never throw.
  }
}

export async function sendPushForNotification(notification, deps = {}) {
  const {
    db = prisma,
    fetchImpl = globalThis.fetch,
    timeoutMs = 5000,
    receiptDelayMs = 15000,
    maxReceiptAttempts = 3,
    schedule = setTimeout,
  } = deps;

  try {
    if (!notification || !PUSH_ELIGIBLE_TYPES.has(notification.type)) {
      return { sent: 0 };
    }
    if (!notification.id || !notification.userId || !notification.workspaceId) {
      return { sent: 0 };
    }
    if (typeof fetchImpl !== 'function') {
      return { sent: 0 };
    }

    const issue = await resolveAuthorizedIssue(notification, db);
    if (!issue) {
      return { sent: 0 };
    }

    const initialRegs = await db.pushToken.findMany({
      where: { userId: notification.userId },
      select: { id: true, userId: true, token: true, updatedAt: true },
    });
    if (!initialRegs.length) {
      return { sent: 0 };
    }

    const body =
      notification.type === 'comment.created'
        ? 'New comment in Orbital'
        : 'New assignment in Orbital';
    const data = {
      notificationId: notification.id,
      issueId: issue.id,
      workspaceId: notification.workspaceId,
    };

    let sent = 0;
    const pendingReceipts = [];

    for (let i = 0; i < initialRegs.length; i += MAX_BATCH_SIZE) {
      const candidateBatch = initialRegs.slice(i, i + MAX_BATCH_SIZE);

      // Re-verify exact registration snapshot from DB immediately before each batch.
      const currentRegs = await db.pushToken.findMany({
        where: {
          id: { in: candidateBatch.map((reg) => reg.id) },
          userId: notification.userId,
        },
        select: { id: true, userId: true, token: true, updatedAt: true },
      });
      const currentById = new Map(currentRegs.map((reg) => [reg.id, reg]));
      const batch = candidateBatch.filter((snap) => {
        const current = currentById.get(snap.id);
        return (
          current &&
          sameRegistrationSnapshot(snap, current) &&
          current.userId === notification.userId &&
          isValidExpoPushToken(current.token)
        );
      });
      if (!batch.length) continue;

      const messages = batch.map((reg) => ({
        to: reg.token,
        title: 'Orbital',
        body,
        sound: 'default',
        data,
      }));

      const response = await fetchWithTimeout(
        fetchImpl,
        EXPO_SEND_URL,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(messages),
        },
        timeoutMs
      );

      if (!response?.ok) continue;
      const payload = await response.json();
      const tickets = Array.isArray(payload?.data) ? payload.data : [];

      for (let idx = 0; idx < batch.length; idx += 1) {
        const reg = batch[idx];
        const ticket = tickets[idx];
        if (!ticket) continue;

        if (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') {
          await deleteStaleRegistration(reg, db);
        } else if (ticket.status === 'ok') {
          sent += 1;
          if (typeof ticket.id === 'string' && ticket.id.length > 0) {
            pendingReceipts.push({ receiptId: ticket.id, reg });
          }
        }
      }
    }

    if (pendingReceipts.length > 0 && maxReceiptAttempts > 0 && typeof schedule === 'function') {
      const handle = schedule(() => {
        void checkReceipts(pendingReceipts, {
          db,
          fetchImpl,
          timeoutMs,
          receiptDelayMs,
          schedule,
          maxReceiptAttempts,
          attempt: 1,
        });
      }, receiptDelayMs);
      if (handle && typeof handle.unref === 'function') {
        handle.unref();
      }
    }

    return { sent };
  } catch {
    return { sent: 0 };
  }
}
