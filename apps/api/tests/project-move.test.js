import { beforeEach, describe, expect, it, vi } from 'vitest';
import prisma from '../src/database/prisma.js';
import { updateProject } from '../src/modules/projects/project.service.js';

vi.mock('../src/database/prisma.js', () => ({
  default: {
    $transaction: vi.fn(),
    issue: { groupBy: vi.fn().mockResolvedValue([]) },
  },
}));

const project = { id: 'p1', workspaceId: 'w1', teamId: 'old', name: 'Launch' };
const move = () => updateProject({ projectId: project.id, workspaceId: 'w1', actorId: 'lead', updates: { teamId: 'new' } });

describe('project moves', () => {
  let tx;
  beforeEach(() => {
    tx = {
      team: { findFirst: vi.fn().mockResolvedValue({ id: 'new' }) },
      workspaceMembership: { findUnique: vi.fn().mockResolvedValue({ role: 'member' }) },
      teamMembership: { findUnique: vi.fn().mockResolvedValue({ role: 'member' }) },
      issue: { findFirst: vi.fn().mockResolvedValue(null) },
      project: {
        findFirst: vi.fn().mockResolvedValueOnce(project).mockResolvedValue(null),
        update: vi.fn().mockResolvedValue({ ...project, teamId: 'new' }),
      },
    };
    prisma.$transaction.mockImplementation((run) => run(tx));
  });

  it('rejects moves that strand issues on another team', async () => {
    tx.issue.findFirst.mockResolvedValue({ id: 'i1' });
    await expect(move()).rejects.toMatchObject({ statusCode: 409, code: 'PROJECT_TEAM_MISMATCH' });
    expect(tx.issue.findFirst).toHaveBeenCalledWith({
      where: { projectId: 'p1', teamId: { not: 'new' } }, select: { id: true },
    });
    expect(tx.project.update).not.toHaveBeenCalled();
  });

  it('rejects moves into a team the caller does not belong to', async () => {
    tx.teamMembership.findUnique.mockResolvedValue(null);
    await expect(move()).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    expect(tx.project.update).not.toHaveBeenCalled();
  });

  it('checks the existing project name in the destination on team-only moves', async () => {
    tx.project.findFirst.mockResolvedValue({ id: 'p2' });
    await expect(move()).rejects.toMatchObject({ statusCode: 409, code: 'DUPLICATE_PROJECT_NAME' });
    expect(tx.project.findFirst).toHaveBeenLastCalledWith({
      where: { workspaceId: 'w1', id: { not: 'p1' }, teamId: 'new', name: { equals: 'Launch', mode: 'insensitive' } },
    });
    expect(tx.project.update).not.toHaveBeenCalled();
  });

  it('allows a move without conflicting issues or destination names', async () => {
    await expect(move()).resolves.toMatchObject({ teamId: 'new', name: 'Launch' });
    expect(tx.project.update).toHaveBeenCalledWith(expect.objectContaining({ data: { teamId: 'new' } }));
  });
});
