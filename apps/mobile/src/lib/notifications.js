const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IDENTIFIER_RE = /^[A-Z][A-Z0-9]{1,5}-\d+$/i;

export function isUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value);
}

export function isIssueIdentifier(value) {
  return typeof value === 'string' && IDENTIFIER_RE.test(value);
}

export function issueRoute({ issueId, issueIdentifier, workspaceId } = {}) {
  if (!isUuid(workspaceId)) {
    return null;
  }

  const target = issueId || issueIdentifier;
  if (!isUuid(target) && !isIssueIdentifier(target)) {
    return null;
  }

  return {
    pathname: '/issues/[id]',
    params: {
      id: String(target),
      workspaceId: String(workspaceId),
    },
  };
}

export function notificationBadgeLabel(type) {
  if (type === 'comment.created') return 'Comment';
  if (type === 'issue.assigned') return 'Assigned';
  return 'Update';
}

export function formatRelativeTime(isoString, nowMs = Date.now()) {
  if (typeof isoString !== 'string' || !isoString) {
    return '';
  }

  const timestamp = Date.parse(isoString);
  if (!Number.isFinite(timestamp) || !Number.isFinite(nowMs)) {
    return '';
  }

  const diffSeconds = Math.floor((nowMs - timestamp) / 1000);
  if (diffSeconds < 60) {
    return 'just now';
  }

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `${diffMinutes}m ago`;
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }

  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

export function extractPushTapRoute(notificationResponse) {
  const data = notificationResponse?.notification?.request?.content?.data;
  if (!data || typeof data !== 'object') {
    return null;
  }

  const { notificationId, issueId, workspaceId } = data;
  if (!isUuid(notificationId) || !isUuid(issueId) || !isUuid(workspaceId)) {
    return null;
  }

  const route = issueRoute({ issueId, workspaceId });
  if (!route) {
    return null;
  }

  return {
    notificationId: String(notificationId),
    route,
  };
}

export function createTapDeduplicator() {
  const seen = new Set();

  return {
    shouldHandle(key) {
      if (typeof key !== 'string' || !key) {
        return false;
      }
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    },
    clear() {
      seen.clear();
    },
  };
}
