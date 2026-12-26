import { beforeEach, describe, expect, it, vi } from 'vitest';
import prisma from '../src/database/prisma.js';
import { updateTeamStatuses } from '../src/modules/teams/team.service.js';
import { updateStatusesSchema } from '../src/modules/teams/team.validation.js';

vi.mock('../src/database/prisma.js', () => ({
  default: {
    team: { findUnique: vi.fn() },
    $transaction: vi.fn(),
  },
}));

const statuses = ['backlog', 'unstarted', 'started', 'completed', 'canceled'].map((category, position) => ({
  id: 'id-' + position, name: category, category, position,
}));
const tx = {
  teamStatus: { findMany: vi.fn(), update: vi.fn(), deleteMany: vi.fn(), create: vi.fn() },
  issue: { updateMany: vi.fn() },
};

describe('workflow identity', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    prisma.team.findUnique.mockResolvedValue({ id: 't' });
    prisma.$transaction.mockImplementation((run) => run(tx));
    tx.teamStatus.findMany.mockResolvedValue(statuses);
  });

  it.each([true, false])('preserves references on a rename (IDs included = %s)', async (withId) => {
    const payload = statuses.map((s) => ({ ...s, id: withId ? s.id : undefined }));
    payload[3].name = 'Shipped';
    const parsed = updateStatusesSchema.parse({ statuses: payload });
    await updateTeamStatuses('t', parsed.statuses);
    expect(tx.teamStatus.deleteMany).not.toHaveBeenCalled();
    expect(tx.teamStatus.create).not.toHaveBeenCalled();
    expect(tx.issue.updateMany).toHaveBeenCalledWith({
      where: { teamId: 't', statusId: 'id-3' },
      data: { statusName: 'Shipped', statusCategory: 'completed' },
    });
  });

  it('supports swapping names while retaining both original status IDs', async () => {
    const payload = statuses.map((s) => ({ ...s }));
    [payload[0].name, payload[1].name] = [payload[1].name, payload[0].name];
    const names = new Map(statuses.map((s) => [s.id, s.name]));
    tx.teamStatus.update.mockImplementation(({ where, data }) => {
      names.set(where.id, data.name);
      expect(new Set(names.values()).size).toBe(names.size);
    });
    await updateTeamStatuses('t', payload);
    expect(names.get('id-0')).toBe('unstarted');
    expect(names.get('id-1')).toBe('backlog');
  });

  it('rejects unknown IDs and ambiguous names before writing', async () => {
    const payload = statuses.map((s) => ({ ...s }));
    payload[0].id = 'other-team';
    await expect(updateTeamStatuses('t', payload)).rejects.toMatchObject({ statusCode: 409 });
    expect(tx.teamStatus.update).not.toHaveBeenCalled();
    payload[0].name = 'STARTED';
    expect(updateStatusesSchema.safeParse({ statuses: payload }).success).toBe(false);
  });

  it('cannot remove a status that still has issues', async () => {
    tx.teamStatus.findMany.mockResolvedValue([...statuses, { id: 'extra', name: 'Queued', category: 'started' }]);
    tx.teamStatus.deleteMany.mockResolvedValue({ count: 0 });
    await expect(updateTeamStatuses('t', statuses)).rejects.toMatchObject({ code: 'STATUS_IN_USE' });
    expect(tx.teamStatus.deleteMany).toHaveBeenCalledWith({
      where: { teamId: 't', id: { in: ['extra'] }, issues: { none: {} } },
    });
  });
});
