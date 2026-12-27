import { beforeEach, describe, expect, it, vi } from 'vitest';
import prisma from '../src/database/prisma.js';
import { syncIssueUpdateToGithub } from '../src/modules/integrations/github/github.service.js';
import { updateIssue } from '../src/modules/issues/issue.service.js';

vi.mock('../src/database/prisma.js', () => ({ default: { $transaction: vi.fn() } }));
vi.mock('../src/modules/integrations/github/github.service.js', () => ({ syncIssueUpdateToGithub: vi.fn() }));

const issue = {
  id: 'issue', identifier: 'ENG-1', title: 'Old title', assigneeId: null,
  teamId: 'team', team: { statuses: [] }, labels: [{ id: 'one' }, { id: 'two' }],
};
const edit = (extra = {}) => updateIssue('ENG-1', 'ws', {
  title: 'New title', assigneeId: 'member', ...extra,
}, 'actor');

describe('issue update transaction', () => {
  let tx;
  let committed;
  beforeEach(() => {
    vi.clearAllMocks();
    committed = false;
    tx = {
      issue: {
        findFirst: vi.fn().mockResolvedValue(issue),
        update: vi.fn(async ({ data }) => ({ ...issue, ...data })),
      },
      workspaceMembership: { findUnique: vi.fn().mockResolvedValue({ userId: 'member', role: 'admin' }) },
      label: { findMany: vi.fn().mockResolvedValue([]) },
      project: { findUnique: vi.fn().mockResolvedValue({ workspaceId: 'ws', teamId: 'other' }) },
      activity: { create: vi.fn(async ({ data }) => data) },
      notification: { findFirst: vi.fn().mockResolvedValue(null), create: vi.fn(async ({ data }) => data) },
    };
    prisma.$transaction.mockImplementation(async (run) => {
      const result = await run(tx);
      committed = true;
      return result;
    });
  });

  it.each([
    [{ status: 'Invalid' }, 'INVALID_STATUS'],
    [{ labelIds: ['missing'] }, 'INVALID_LABELS'],
    [{ projectId: 'other-project' }, 'PROJECT_TEAM_MISMATCH'],
  ])('validates %j before writing any changes', async (extra, code) => {
    await expect(edit(extra)).rejects.toMatchObject({ statusCode: 400, code });
    expect(tx.issue.update).not.toHaveBeenCalled();
    expect(tx.activity.create).not.toHaveBeenCalled();
    expect(tx.notification.create).not.toHaveBeenCalled();
    expect(syncIssueUpdateToGithub).not.toHaveBeenCalled();
  });

  it.each(['issue', 'activity', 'notification'])('aborts the entire edit on %s write failure', async (model) => {
    tx[model][model === 'issue' ? 'update' : 'create'].mockRejectedValueOnce(new Error('Write failed'));
    await expect(edit()).rejects.toThrow('Write failed');
    expect(committed).toBe(false);
    expect(syncIssueUpdateToGithub).not.toHaveBeenCalled();
  });

  it('retries aborted transactions without duplicating the outbound sync', async () => {
    tx.notification.create.mockRejectedValueOnce({ code: 'P2034' });
    await edit();
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(syncIssueUpdateToGithub).toHaveBeenCalledTimes(1);
  });

  it('returns persistent conflicts after three attempts', async () => {
    tx.notification.create.mockRejectedValue({ code: 'P2034' });
    await expect(edit()).rejects.toMatchObject({ code: 'P2034' });
    expect(prisma.$transaction).toHaveBeenCalledTimes(3);
    expect(syncIssueUpdateToGithub).not.toHaveBeenCalled();
  });

  it('records only changed fields, notifies with the saved title and syncs after commit', async () => {
    tx.label.findMany.mockResolvedValue(issue.labels);
    syncIssueUpdateToGithub.mockImplementationOnce(() => expect(committed).toBe(true));
    await edit({ labelIds: ['two', 'one'] });
    expect(tx.activity.create.mock.calls.map(([{ data }]) => data.type))
      .toEqual(['issue.title_changed', 'issue.assignee_changed']);
    expect(tx.notification.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ userId: 'member', message: 'You were assigned to "New title"' }),
    }));
    expect(syncIssueUpdateToGithub).toHaveBeenCalledTimes(1);
  });
});
