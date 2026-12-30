export const DEFAULT_COLUMNS = [
  { name: 'Backlog', color: '#6E7681', category: 'backlog' },
  { name: 'Todo', color: '#E3B341', category: 'unstarted' },
  { name: 'In Progress', color: '#F0883E', category: 'started' },
  { name: 'Done', color: '#3FB950', category: 'completed' },
  { name: 'Canceled', color: '#8B949E', category: 'canceled' },
];

export const PRIORITY_OPTIONS = [
  { value: 'urgent', label: 'Urgent', variant: 'danger' },
  { value: 'high', label: 'High', variant: 'warning' },
  { value: 'medium', label: 'Medium', variant: 'accent' },
  { value: 'low', label: 'Low', variant: 'default' },
  { value: 'none', label: 'No priority', variant: 'ghost' },
];

export const PRIORITY_META = PRIORITY_OPTIONS.reduce((acc, option) => {
  acc[option.value] = option;
  return acc;
}, {});

/**
 * Extract a valid scalar string ID from a string or entity object.
 * Returns null for missing, empty, or malformed objects.
 */
export function idOf(value) {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const raw = value.id ?? value._id;
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      return trimmed ? trimmed : null;
    }
  }
  return null;
}

export function statusesForTeam(team) {
  return Array.isArray(team?.statuses) && team.statuses.length > 0
    ? team.statuses
    : DEFAULT_COLUMNS;
}

/**
 * Resolve an issue's status against team statuses by exact lowercased name,
 * then category, then 'unstarted', then the first status. Preserves server spelling.
 */
export function resolveStatus(issue, team) {
  const statuses = statusesForTeam(team);
  const rawName = typeof issue?.status === 'string' ? issue.status.trim().toLowerCase() : '';
  const rawCategory =
    typeof issue?.statusCategory === 'string' ? issue.statusCategory.trim().toLowerCase() : '';

  if (rawName) {
    const byName = statuses.find((s) => typeof s?.name === 'string' && s.name.trim().toLowerCase() === rawName);
    if (byName) return byName;
  }

  if (rawCategory) {
    const byCategory = statuses.find(
      (s) => typeof s?.category === 'string' && s.category.trim().toLowerCase() === rawCategory
    );
    if (byCategory) return byCategory;
  }

  const unstarted = statuses.find(
    (s) => typeof s?.category === 'string' && s.category.trim().toLowerCase() === 'unstarted'
  );
  return unstarted || statuses[0];
}

export function isWorkspaceAdmin(workspaceOrMember) {
  const role = workspaceOrMember?.role ?? workspaceOrMember?.currentRole ?? null;
  return role === 'owner' || role === 'admin';
}

/**
 * Filter workspace members to assignable candidates for a team.
 * Excludes invited members and members without a valid user id.
 * Always keeps keepUserId visible if present as a non-invited member with a valid user id.
 */
export function assignableMembers(members, teamId, keepUserId) {
  if (!Array.isArray(members)) return [];

  const targetTeamId = idOf(teamId);
  const keptId = idOf(keepUserId);

  return members.filter((member) => {
    if (!member || typeof member !== 'object') return false;
    if (member.status === 'invited') return false;

    const memberUserId = idOf(member.user);
    if (!memberUserId) return false;

    if (keptId && memberUserId === keptId) return true;
    if (isWorkspaceAdmin(member)) return true;
    if (!targetTeamId) return true;
    if (!Array.isArray(member.teamIds)) return true;

    return member.teamIds.some((id) => idOf(id) === targetTeamId);
  });
}

/**
 * Compute GitHub publishing options for create or detail mode.
 */
export function githubPublishOptions(integration, role, mode = 'create') {
  const rawMappings = integration?.repoMappings;
  const entries =
    rawMappings && typeof rawMappings === 'object' && !Array.isArray(rawMappings)
      ? Object.entries(rawMappings)
      : [];
  const repos = entries
    .filter(([repo, mapping]) => {
      if (typeof repo !== 'string' || repo.trim().length === 0) return false;
      if (mode === 'detail') {
        return (mapping?.syncMode || 'two_way') === 'two_way';
      }
      return mapping?.syncMode === 'two_way';
    })
    .map(([repo]) => repo)
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));

  const permission = integration?.settings?.publishPermission || 'admins';
  const isAdmin = role === 'owner' || role === 'admin';
  const canPublish = repos.length > 0 && (permission !== 'admins' || isAdmin);
  const defaultOn = integration?.settings?.publishDefault === 'opt_out';

  return { repos, canPublish, defaultOn };
}

/**
 * Strictly validate that a URL is an HTTPS GitHub URL with no embedded credentials.
 */
export function isValidGithubUrl(url) {
  if (typeof url !== 'string' || !url.startsWith('https://github.com/')) {
    return false;
  }
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase() === 'github.com' &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

/**
 * Normalize a GitHub issue link for safe display in the mobile UI.
 */
export function githubLinkView(link) {
  if (link?.restricted) {
    return {
      restricted: true,
      label: 'Private repository',
      externalId: null,
      url: null,
      canOpen: false,
      canRetry: false,
      hasError: Boolean(link.syncError),
      errorMessage: link.syncError ? 'GitHub sync failed' : null,
    };
  }

  const issueNumber = link?.issueNumber ?? null;
  const externalId = link?.externalId ?? null;
  const repoFullName = typeof link?.repoFullName === 'string' ? link.repoFullName.trim() : '';
  const url = typeof link?.url === 'string' ? link.url : null;
  const canOpen = Boolean(url && isValidGithubUrl(url));

  let label = 'GitHub issue';
  if (repoFullName && issueNumber != null) {
    label = `${repoFullName}#${issueNumber}`;
  } else if (repoFullName) {
    label = repoFullName;
  } else if (issueNumber != null) {
    label = `GitHub #${issueNumber}`;
  }

  const hasError = Boolean(link?.syncError);

  return {
    restricted: false,
    label,
    issueNumber,
    externalId,
    url,
    canOpen,
    canRetry: hasError,
    hasError,
    errorMessage: hasError ? link.syncError : null,
  };
}

/**
 * Return global workspace labels (no teamId) plus labels scoped to teamId.
 */
export function labelsForTeam(labels, teamId) {
  if (!Array.isArray(labels)) return [];
  const targetTeamId = idOf(teamId);

  return labels.filter((label) => {
    if (!label || typeof label !== 'object') return false;
    const labelTeamId = idOf(label.teamId);
    if (!labelTeamId) return true;
    return Boolean(targetTeamId && labelTeamId === targetTeamId);
  });
}
