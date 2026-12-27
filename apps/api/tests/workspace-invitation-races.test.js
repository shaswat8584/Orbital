import { beforeEach, describe, expect, it, vi } from 'vitest';
import prisma from '../src/database/prisma.js';
import {
  acceptWorkspaceInvitation,
  declinePendingInvitation,
  inviteMemberToWorkspace,
  revokeWorkspaceInvitation,
  createWorkspace,
} from '../src/modules/workspaces/workspace.service.js';
import { createWorkspaceSchema, updateWorkspaceSchema } from '../src/modules/workspaces/workspace.validation.js';

vi.mock('../src/database/prisma.js', () => ({
  default: {
    $transaction: vi.fn(),
    user: { findUnique: vi.fn() },
    workspace: { findUnique: vi.fn(), create: vi.fn() },
    workspaceInvitation: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      updateMany: vi.fn(),
      update: vi.fn(),
      create: vi.fn(),
    },
  },
}));

const email = 'member@example.com';
const invitation = { id: 'invite', workspaceId: 'ws', email, status: 'pending', tokenHash: 'original' };
const recipient = { membershipId: invitation.id, userEmail: email };
const invite = () => inviteMemberToWorkspace({ workspaceId: 'ws', inviterId: 'admin', email });

describe('concurrent invitation decisions', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    prisma.workspaceInvitation.findUnique.mockResolvedValue({
      ...invitation, expiresAt: new Date(Date.now() + 60_000),
    });
  });

  it('revokes pending invitations only within the requested workspace', async () => {
    prisma.workspaceInvitation.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValue({ count: 0 });
    const input = { workspaceId: 'ws', invitationId: 'invite' };
    await revokeWorkspaceInvitation(input);
    expect(prisma.workspaceInvitation.updateMany).toHaveBeenCalledWith({
      where: { id: 'invite', workspaceId: 'ws', status: 'pending' }, data: { status: 'declined' },
    });
    await expect(revokeWorkspaceInvitation(input)).rejects.toMatchObject({ statusCode: 404 });
  });

  it.each(['overview', 'projects', 'issues', 'my-issues', 'teams', 'profile', 'members'])(
    'reserves /%s even when the slug is generated',
    async (slug) => {
      expect(createWorkspaceSchema.safeParse({ name: 'Example', slug }).success).toBe(false);
      expect(updateWorkspaceSchema.safeParse({ slug }).success).toBe(false);
      prisma.workspace.create.mockImplementation(async ({ data }) => ({ slug: data.slug, memberships: [{}], teams: [{}] }));
      const result = await createWorkspace({ name: slug, userId: 'user' });
      expect(result.workspace.slug).toBe(slug + '-workspace');
    }
  );

  it('checks the original token, status and expiry inside the membership transaction', async () => {
    const tx = {
      workspaceInvitation: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
      workspaceMembership: { create: vi.fn() },
    };
    prisma.$transaction.mockImplementation((run) => run(tx));
    prisma.user.findUnique.mockResolvedValue({ email });
    await expect(acceptWorkspaceInvitation({ token: 'link-token', userId: 'user' }))
      .rejects.toMatchObject({ statusCode: 409, code: 'INVITATION_NO_LONGER_PENDING' });
    expect(tx.workspaceInvitation.updateMany).toHaveBeenCalledWith({
      where: { id: 'invite', tokenHash: 'original', status: 'pending', expiresAt: { gt: expect.any(Date) } },
      data: { status: 'accepted' },
    });
    expect(tx.workspaceMembership.create).not.toHaveBeenCalled();
  });

  it('cannot decline an invitation already consumed by another request', async () => {
    prisma.workspaceInvitation.updateMany.mockResolvedValue({ count: 0 });
    await expect(declinePendingInvitation(recipient)).rejects.toMatchObject({ statusCode: 409 });
    expect(prisma.workspaceInvitation.updateMany).toHaveBeenCalledWith({
      where: { id: 'invite', tokenHash: 'original', status: 'pending', expiresAt: { gt: expect.any(Date) } },
      data: { status: 'declined' },
    });
  });

  it('returns the same conflict for concurrent pending inserts and expired-link refreshes', async () => {
    prisma.workspaceInvitation.findFirst.mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ...invitation, expiresAt: new Date(0) });
    prisma.workspaceInvitation.create.mockRejectedValueOnce({ code: 'P2002' });
    prisma.workspaceInvitation.update.mockRejectedValueOnce({ code: 'P2025' });
    const conflict = { statusCode: 409, code: 'INVITATION_ALREADY_EXISTS' };
    await expect(invite()).rejects.toMatchObject(conflict);
    await expect(invite()).rejects.toMatchObject(conflict);
    expect(prisma.workspaceInvitation.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'invite', status: 'pending', expiresAt: { lte: expect.any(Date) } },
    }));
  });
});
