import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_COLUMNS,
  PRIORITY_OPTIONS,
  PRIORITY_META,
  idOf,
  statusesForTeam,
  resolveStatus,
  isWorkspaceAdmin,
  assignableMembers,
  githubPublishOptions,
  githubLinkView,
  isValidGithubUrl,
  labelsForTeam,
} from '../src/lib/issues.js';

test('idOf returns scalar string ID or null for malformed values', () => {
  assert.equal(idOf('abc-123'), 'abc-123');
  assert.equal(idOf('  abc  '), 'abc');
  assert.equal(idOf({ id: 'id-1' }), 'id-1');
  assert.equal(idOf({ _id: 'mongo-1' }), 'mongo-1');
  assert.equal(idOf({ id: 'primary', _id: 'secondary' }), 'primary');
  assert.equal(idOf({ id: { nested: true } }), null);
  assert.equal(idOf({}), null);
  assert.equal(idOf(''), null);
  assert.equal(idOf('   '), null);
  assert.equal(idOf(null), null);
  assert.equal(idOf(undefined), null);
  assert.equal(idOf(42), null);
  assert.equal(idOf(['abc']), null);
});

test('DEFAULT_COLUMNS and PRIORITY metadata match agreed contracts', () => {
  assert.equal(DEFAULT_COLUMNS.length, 5);
  assert.equal(DEFAULT_COLUMNS[0].name, 'Backlog');
  assert.equal(DEFAULT_COLUMNS[0].color, '#6E7681');
  assert.equal(DEFAULT_COLUMNS[4].category, 'canceled');

  assert.equal(PRIORITY_OPTIONS.length, 5);
  assert.equal(PRIORITY_META.urgent.variant, 'danger');
  assert.equal(PRIORITY_META.high.variant, 'warning');
  assert.equal(PRIORITY_META.medium.variant, 'accent');
  assert.equal(PRIORITY_META.low.variant, 'default');
  assert.equal(PRIORITY_META.none.label, 'No priority');
  assert.equal(PRIORITY_META.none.variant, 'ghost');
});

test('resolveStatus matches custom team statuses by name, category, unstarted, then first', () => {
  const team = {
    statuses: [
      { name: 'Triage', color: '#6E7681', category: 'backlog' },
      { name: 'Queued', color: '#E3B341', category: 'unstarted' },
      { name: 'In Review', color: '#F0883E', category: 'started' },
      { name: 'Shipped', color: '#3FB950', category: 'completed' },
    ],
  };

  assert.deepEqual(statusesForTeam(team), team.statuses);
  assert.deepEqual(statusesForTeam({}), DEFAULT_COLUMNS);

  // Exact lowercased name match preserves server spelling
  assert.equal(resolveStatus({ status: 'in review', statusCategory: 'completed' }, team).name, 'In Review');
  // Falls back to category match
  assert.equal(resolveStatus({ status: 'Unknown', statusCategory: 'completed' }, team).name, 'Shipped');
  // Falls back to unstarted
  assert.equal(resolveStatus({ status: 'Unknown', statusCategory: 'nope' }, team).name, 'Queued');
  // Falls back to first status if no unstarted exists
  const noUnstarted = { statuses: [{ name: 'Draft', category: 'backlog' }] };
  assert.equal(resolveStatus({}, noUnstarted).name, 'Draft');
});

test('isWorkspaceAdmin recognizes owner and admin roles', () => {
  assert.equal(isWorkspaceAdmin({ role: 'owner' }), true);
  assert.equal(isWorkspaceAdmin({ role: 'admin' }), true);
  assert.equal(isWorkspaceAdmin({ currentRole: 'admin' }), true);
  assert.equal(isWorkspaceAdmin({ role: 'member' }), false);
  assert.equal(isWorkspaceAdmin(null), false);
});

test('assignableMembers filters invited/missing userIds, keeps keepUserId, and exempts admins', () => {
  const members = [
    { user: { id: 'u-invited' }, role: 'member', status: 'invited', teamIds: ['t-1'] },
    { user: null, role: 'member', status: 'active', teamIds: ['t-1'] },
    { user: { bad: true }, role: 'member', status: 'active', teamIds: ['t-1'] },
    { user: { id: 'u-admin' }, role: 'admin', status: 'active', teamIds: [] },
    { user: { id: 'u-team1' }, role: 'member', status: 'active', teamIds: ['t-1'] },
    { user: { id: 'u-team2' }, role: 'member', status: 'active', teamIds: ['t-2'] },
    { user: { id: 'u-unscoped' }, role: 'member', status: 'active' },
  ];

  const result = assignableMembers(members, 't-1', 'u-team2');
  assert.deepEqual(
    result.map((m) => m.user.id),
    ['u-admin', 'u-team1', 'u-team2', 'u-unscoped']
  );

  // keepUserId cannot resurrect an invited member
  const withInvitedKeep = assignableMembers(members, 't-1', 'u-invited');
  assert.equal(
    withInvitedKeep.some((m) => idOf(m.user) === 'u-invited'),
    false
  );
});

test('githubPublishOptions handles keyed repoMappings, create vs detail syncMode, sorting, and permission defaults', () => {
  const integration = {
    repoMappings: {
      'zeta/repo': { syncMode: 'two_way' },
      'Alpha/repo': {},
      'beta/repo': { syncMode: 'one_way' },
      'delta/repo': { syncMode: 'two_way' },
    },
    settings: {
      publishDefault: 'opt_out',
    },
  };

  // Default publishPermission is 'admins'; create mode strictly requires syncMode === 'two_way'
  const memberCreate = githubPublishOptions(integration, 'member', 'create');
  assert.deepEqual(memberCreate, {
    repos: ['delta/repo', 'zeta/repo'],
    canPublish: false,
    defaultOn: true,
  });

  const adminCreate = githubPublishOptions(integration, 'admin', 'create');
  assert.deepEqual(adminCreate, {
    repos: ['delta/repo', 'zeta/repo'],
    canPublish: true,
    defaultOn: true,
  });

  // Detail mode treats missing syncMode as two_way and sorts case-insensitively
  const adminDetail = githubPublishOptions(integration, 'owner', 'detail');
  assert.deepEqual(adminDetail, {
    repos: ['Alpha/repo', 'delta/repo', 'zeta/repo'],
    canPublish: true,
    defaultOn: true,
  });

  // Explicit members permission allows members to publish and opt_in defaults off
  const memberAllowed = githubPublishOptions(
    { ...integration, settings: { publishPermission: 'members', publishDefault: 'opt_in' } },
    'member',
    'create'
  );
  assert.equal(memberAllowed.canPublish, true);
  assert.equal(memberAllowed.defaultOn, false);
});

test('isValidGithubUrl strictly allows only https://github.com/ URLs', () => {
  assert.equal(isValidGithubUrl('https://github.com/acme/orbital/issues/42'), true);
  assert.equal(isValidGithubUrl('http://github.com/acme/orbital/issues/42'), false);
  assert.equal(isValidGithubUrl('https://github.com.evil.com/acme/orbital/issues/42'), false);
  assert.equal(isValidGithubUrl('https://user:pass@github.com/acme/orbital/issues/42'), false);
  assert.equal(isValidGithubUrl('javascript:alert(1)'), false);
  assert.equal(isValidGithubUrl(''), false);
});

test('githubLinkView handles restricted, valid open, and invalid URLs', () => {
  const restricted = githubLinkView({
    restricted: true,
    url: 'https://github.com/private/repo/issues/1',
    externalId: 'gh-1',
    syncError: 'Token expired',
  });
  assert.deepEqual(restricted, {
    restricted: true,
    label: 'Private repository',
    externalId: null,
    url: null,
    canOpen: false,
    canRetry: false,
    hasError: true,
    errorMessage: 'GitHub sync failed',
  });

  const valid = githubLinkView({
    restricted: false,
    repoFullName: 'acme/orbital',
    issueNumber: 17,
    externalId: 'gh-17',
    url: 'https://github.com/acme/orbital/issues/17',
    syncError: null,
  });
  assert.deepEqual(valid, {
    restricted: false,
    label: 'acme/orbital#17',
    issueNumber: 17,
    externalId: 'gh-17',
    url: 'https://github.com/acme/orbital/issues/17',
    canOpen: true,
    canRetry: false,
    hasError: false,
    errorMessage: null,
  });

  const unsafeUrl = githubLinkView({
    repoFullName: 'acme/orbital',
    issueNumber: 18,
    url: 'https://evil.example/issue/18',
    syncError: 'Webhook timeout',
  });
  assert.equal(unsafeUrl.canOpen, false);
  assert.equal(unsafeUrl.canRetry, true);
  assert.equal(unsafeUrl.hasError, true);
  assert.equal(unsafeUrl.errorMessage, 'Webhook timeout');
});

test('labelsForTeam returns global labels and labels scoped to the team', () => {
  const labels = [
    { id: 'l-1', name: 'Global' },
    { id: 'l-2', name: 'Global null', teamId: null },
    { id: 'l-3', name: 'Team 1', teamId: 't-1' },
    { id: 'l-4', name: 'Team 1 obj', teamId: { _id: 't-1' } },
    { id: 'l-5', name: 'Team 2', teamId: 't-2' },
  ];

  assert.deepEqual(
    labelsForTeam(labels, 't-1').map((l) => l.id),
    ['l-1', 'l-2', 'l-3', 'l-4']
  );

  assert.deepEqual(
    labelsForTeam(labels, null).map((l) => l.id),
    ['l-1', 'l-2']
  );
});
