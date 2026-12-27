import { expect, it } from 'vitest';
import { assignableMembers, canDeleteRecord, canManageTeam } from './access.js';

const members = [
  { role: 'admin', user: { id: 'admin' }, teamIds: [] },
  { role: 'member', user: { id: 'in' }, teamIds: ['t1'] },
  { role: 'member', user: { id: 'out' }, teamIds: ['t2'] },
  { role: 'member', status: 'invited', user: { email: 'pending@example.com' } },
];
const names = (list) => list.map((member) => member.user.id);

it('lists only people who can open the team', () => {
  expect(names(assignableMembers(members, 't1'))).toEqual(['admin', 'in']);
  expect(names(assignableMembers(members))).toEqual(['admin', 'in', 'out']);
  expect(names(assignableMembers(members, 't1', 'out'))).toEqual(['admin', 'in', 'out']);
  expect(assignableMembers(undefined, 't1')).toEqual([]);
});

it('lets team leads and workspace admins manage a team', () => {
  expect(canManageTeam({ role: 'member' }, { userRole: 'lead' })).toBe(true);
  expect(canManageTeam({ role: 'owner' }, undefined)).toBe(true);
  expect(canManageTeam({ role: 'member' }, { userRole: 'member' })).toBe(false);
});

it('never treats a missing creator and a missing user as the same person', () => {
  expect(canDeleteRecord({ workspace: { role: 'member' }, user: null, creator: undefined })).toBe(false);
  expect(canDeleteRecord({ workspace: { role: 'member' }, user: { id: 'a' }, creator: { id: 'a' } })).toBe(true);
});
