/**
 * Extracts a workspace invitation token from any format:
 * - Direct token (hex / alphanumeric)
 * - Path-based URL: https://domain.com/invite/<token>
 * - Query-based URL: https://domain.com/?token=<token>
 * - Relative path: /invite/<token>
 */
export function extractInviteToken(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();

  // 1. Path-based pattern: /invite/<token>
  const pathMatch = trimmed.match(/(?:^|\/|\/invite\/)([a-f0-9]{32,64})(?:[/?#]|$)/i);
  if (pathMatch && pathMatch[1]) {
    return pathMatch[1];
  }

  // 2. Query parameter pattern: ?token=<token> or &token=<token>
  const queryMatch = trimmed.match(/[?&]token=([a-zA-Z0-9_-]+)/i);
  if (queryMatch && queryMatch[1]) {
    return queryMatch[1];
  }

  // 3. Robust URL parser fallback
  try {
    const urlString = trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? trimmed
      : `https://orbital.local/${trimmed.replace(/^\/+/, '')}`;
    const parsed = new window.URL(urlString);

    const qToken = parsed.searchParams.get('token');
    if (qToken) return qToken.trim();

    const pathToken = parsed.pathname.match(/\/invite\/([a-zA-Z0-9_-]+)/i);
    if (pathToken && pathToken[1]) return pathToken[1];
  } catch {
    // Ignore URL constructor parse errors
  }

  // 4. Fallback: strip domain/path prefix if any and return stripped string
  return trimmed
    .replace(/^.*\/invite\//i, '')
    .replace(/^.*\?token=/i, '')
    .split(/[/?#]/)[0]
    .trim();
}

