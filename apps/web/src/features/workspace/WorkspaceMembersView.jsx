import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Users,
  UserPlus,
  Search,
  Shield,
  Trash2,
  Loader2,
  Check,
  AlertCircle,
  Mail,
  X,
  RefreshCw,
} from 'lucide-react';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  TableEmpty,
  Status,
  StatusIndicator,
  StatusLabel,
  Pill,
  AvatarStack,
  SnippetCopyButton,
} from '../../components/kibo-ui/index.js';
import { api } from '../../lib/apiClient.js';
import { useWorkspace } from './WorkspaceContext.jsx';

export function WorkspaceMembersView() {
  const { currentWorkspace, loading: wsLoading, fetchWorkspaceMembers } = useWorkspace();
  return (
    <MemberList
      key={currentWorkspace?.id}
      currentWorkspace={currentWorkspace}
      wsLoading={wsLoading}
      fetchWorkspaceMembers={fetchWorkspaceMembers}
    />
  );
}

function MemberList({ currentWorkspace, wsLoading, fetchWorkspaceMembers }) {
  const latestRequest = useRef(0);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Invite modal state
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [inviteSubmitting, setInviteSubmitting] = useState(false);
  const [inviteError, setInviteError] = useState(null);
  const [inviteToken, setInviteToken] = useState(null);

  // Remove confirmation modal state
  const [memberToRemove, setMemberToRemove] = useState(null);
  const [removing, setRemoving] = useState(false);

  // Invite row action states
  const [resendingId, setResendingId] = useState(null);

  const isOwnerOrAdmin =
    currentWorkspace?.role === 'owner' || currentWorkspace?.role === 'admin';
  const isOwner = currentWorkspace?.role === 'owner';

  const fetchMembers = useCallback(async (options) => {
    if (!currentWorkspace?.id) {
      if (!wsLoading) {
        setLoading(false);
      }
      return;
    }
    const request = ++latestRequest.current;
    try {
      setLoading(true);
      setLoadError(null);
      const res = fetchWorkspaceMembers
        ? await fetchWorkspaceMembers({ ...options, throwOnError: true })
        : await api.get(`/workspaces/${currentWorkspace.id}/members`);
      if (request === latestRequest.current) setMembers(Array.isArray(res) ? res : []);
    } catch (err) {
      if (request !== latestRequest.current) return;
      setLoadError(err.message || 'Failed to load workspace members.');
      setMembers([]);
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, [currentWorkspace?.id, wsLoading, fetchWorkspaceMembers]);

  useEffect(() => {
    // People join and change roles outside this tab.
    fetchMembers({ forceRefresh: true });
  }, [fetchMembers]);

  const handleRoleChange = async (membershipId, newRole) => {
    if (!currentWorkspace?.id) return;
    try {
      setError(null);
      await api.patch(
        `/workspaces/${currentWorkspace.id}/members/${membershipId}`,
        { role: newRole }
      );
      setSuccess('Member role updated successfully');
      setTimeout(() => setSuccess(null), 3000);
      await fetchMembers({ forceRefresh: true });
    } catch (err) {
      setError(err.message || 'Failed to update member role');
    }
  };

  const handleInvite = async (e) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !currentWorkspace?.id) return;

    setInviteSubmitting(true);
    setInviteError(null);
    setInviteToken(null);

    try {
      const res = await api.post(`/workspaces/${currentWorkspace.id}/invitations`, {
        email: inviteEmail.trim(),
        role: inviteRole,
      });

      if (res?.invitationToken) {
        setInviteToken(res.invitationToken);
      }
      setInviteEmail('');
      setSuccess('Invitation created successfully');
      setTimeout(() => setSuccess(null), 3000);
      await fetchMembers({ forceRefresh: true });
    } catch (err) {
      setInviteError(err.message || 'Failed to send invitation');
    } finally {
      setInviteSubmitting(false);
    }
  };

  const handleRemoveMember = async () => {
    if (!memberToRemove || !currentWorkspace?.id) return;

    setRemoving(true);
    setError(null);
    const isInvitation = memberToRemove.status === 'invited';
    try {
      await api.delete(
        `/workspaces/${currentWorkspace.id}/${isInvitation ? 'invitations' : 'members'}/${memberToRemove.id}`
      );
      setSuccess(isInvitation ? 'Invitation revoked' : 'Member removed from workspace');
      setTimeout(() => setSuccess(null), 3000);
      setMemberToRemove(null);
      await fetchMembers({ forceRefresh: true });
    } catch (err) {
      setMemberToRemove(null);
      setError(err.message || (isInvitation ? 'Could not revoke the invitation. Try again.' : 'Could not remove member. Try again.'));
      if (err.status === 404) await fetchMembers({ forceRefresh: true });
    } finally {
      setRemoving(false);
    }
  };

  const handleResendInvite = async (membershipId) => {
    if (!currentWorkspace?.id) return;
    setResendingId(membershipId);
    setError(null);
    setSuccess(null);
    try {
      const res = await api.post(
        `/workspaces/${currentWorkspace.id}/invitations/${membershipId}/resend`
      );
      if (res?.invitationToken) {
        const link = `${window.location.origin}/invite/${res.invitationToken}`;
        try {
          await navigator.clipboard.writeText(link);
          setSuccess('Invitation resent. Link copied to clipboard.');
        } catch {
          setError('Invitation resent. Allow clipboard access and copy the link again.');
        }
      } else {
        setSuccess('Invitation resent.');
      }
      setTimeout(() => setSuccess(null), 3000);
      await fetchMembers({ forceRefresh: true });
    } catch (err) {
      setError(err.message || 'Failed to resend invitation');
    } finally {
      setResendingId(null);
    }
  };

  const filteredMembers = members.filter((m) => {
    const name = m.user?.name?.toLowerCase() || '';
    const email = m.user?.email?.toLowerCase() || '';
    const q = searchQuery.toLowerCase();
    return name.includes(q) || email.includes(q);
  });

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-medium tracking-tight text-text-primary">
            Workspace members
          </h1>
          <p className="text-xs text-text-secondary mt-1">
            Manage who has access to {currentWorkspace?.name} and their administrative roles.
          </p>
        </div>
        {isOwnerOrAdmin && (
          <button
            type="button"
            onClick={() => {
              setIsInviteOpen(true);
              setInviteToken(null);
              setInviteError(null);
            }}
            className="h-8 px-3 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium flex items-center gap-1.5 transition-colors self-start sm:self-auto"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Invite member</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-md bg-danger/10 border border-danger/20 text-xs text-danger flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-3 rounded-md bg-success/10 border border-success/20 text-xs text-success flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <div className="space-y-3">
        {/* Header Toolbar & Search */}
        <div className="p-3 bg-surface border border-border rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-text-muted" />
            {!loading && !loadError && (
              <Pill className="font-mono tabular-nums bg-background">
                {members.length} {members.length === 1 ? 'member' : 'members'}
              </Pill>
            )}
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              placeholder="Filter members..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-8 pl-8 pr-3 rounded-md bg-background border border-border text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
            />
          </div>
        </div>

        {/* Member Table */}
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Member</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Joined</TableHead>
              {isOwnerOrAdmin && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading || (wsLoading && !currentWorkspace) ? (
              <TableEmpty colSpan={isOwnerOrAdmin ? 5 : 4}>
                <div className="flex flex-col items-center gap-2">
                  <Loader2 className="w-5 h-5 animate-spin text-accent" />
                  <span>Loading members...</span>
                </div>
              </TableEmpty>
            ) : loadError ? (
              <TableEmpty colSpan={isOwnerOrAdmin ? 5 : 4}>
                <div className="flex items-center justify-center gap-3">
                  <span role="alert">{loadError}</span>
                  <button
                    type="button"
                    onClick={() => fetchMembers({ forceRefresh: true })}
                    className="rounded border border-border px-3 py-1 text-xs text-text-primary transition-colors duration-150 ease-out hover:bg-surface-hover"
                  >
                    Retry
                  </button>
                </div>
              </TableEmpty>
            ) : !currentWorkspace ? (
              <TableEmpty colSpan={isOwnerOrAdmin ? 5 : 4}>
                No active workspace selected.
              </TableEmpty>
            ) : filteredMembers.length === 0 ? (
              <TableEmpty colSpan={isOwnerOrAdmin ? 5 : 4}>
                No members matching your search.
              </TableEmpty>
            ) : (
              filteredMembers.map((m) => {
                const u = m.user || {};
                const isCurrentOwner = m.role === 'owner';

                return (
                  <TableRow key={m.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <AvatarStack
                          items={[{ id: m.id, name: u.name || u.email || 'Member', avatarUrl: u.avatarUrl }]}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-text-primary truncate">
                            {u.name || 'Invited user'}
                          </div>
                          <div className="text-[11px] text-text-muted truncate">
                            {u.email}
                          </div>
                        </div>
                      </div>
                    </TableCell>

                    <TableCell>
                      {m.status === 'invited' ? (
                        <Status status="warning">
                          <StatusIndicator />
                          <StatusLabel>Pending invite</StatusLabel>
                        </Status>
                      ) : (
                        <Status status="online">
                          <StatusIndicator />
                          <StatusLabel className="capitalize">{m.status}</StatusLabel>
                        </Status>
                      )}
                    </TableCell>

                    <TableCell>
                      {m.status === 'active' && isOwnerOrAdmin && !isCurrentOwner && (isOwner || m.role !== 'admin') ? (
                        <select
                          value={m.role}
                          onChange={(e) => handleRoleChange(m.id, e.target.value)}
                          className="h-7 px-2 rounded-md bg-background border border-border text-xs text-text-primary focus:outline-none focus:border-accent capitalize"
                        >
                          <option value="member">Member</option>
                          <option value="admin">Admin</option>
                        </select>
                      ) : (
                        <Pill className="capitalize bg-background">
                          {isCurrentOwner && <Shield className="w-3 h-3 text-accent" />}
                          <span>{m.role}</span>
                        </Pill>
                      )}
                    </TableCell>

                    <TableCell className="text-text-muted text-[11px] font-mono tabular-nums whitespace-nowrap">
                      {m.createdAt
                        ? new Date(m.createdAt).toLocaleDateString(undefined, {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          })
                        : '—'}
                    </TableCell>

                    {isOwnerOrAdmin && (
                      <TableCell className="text-right">
                        {m.status === 'invited' ? (
                          <div className="flex items-center justify-end gap-1">
                            {m.invitationToken && (
                              <SnippetCopyButton
                                value={`${window.location.origin}/invite/${m.invitationToken}`}
                                label="Copy"
                                onCopy={() => {
                                  setError(null);
                                  setSuccess('Invitation link copied to clipboard');
                                  setTimeout(() => setSuccess(null), 3000);
                                }}
                                onCopyError={() => {
                                  setSuccess(null);
                                  setError('Could not copy the link. Allow clipboard access and try again.');
                                }}
                              />
                            )}
                            <button
                              type="button"
                              onClick={() => handleResendInvite(m.id)}
                              disabled={resendingId === m.id}
                              title="Resend invitation link"
                              aria-label={`Resend invitation to ${u.email || 'user'}`}
                              className="p-1 rounded text-text-muted hover:text-accent hover:bg-surface-hover transition-colors disabled:opacity-50"
                            >
                              <RefreshCw
                                className={`w-4 h-4 ${
                                  resendingId === m.id ? 'animate-spin text-accent' : ''
                                }`}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => setMemberToRemove(m)}
                              title="Revoke invitation"
                              aria-label={`Revoke invitation for ${u.email || 'user'}`}
                              className="p-1 rounded text-text-muted hover:text-danger hover:bg-danger/10 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ) : !isCurrentOwner && (isOwner || m.role !== 'admin') ? (
                          <button
                            type="button"
                            onClick={() => setMemberToRemove(m)}
                            title="Remove member"
                            aria-label={`Remove ${u.name || u.email}`}
                            className="p-1 rounded text-text-muted hover:text-danger hover:bg-danger/10 transition-colors inline-flex"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : (
                          <span className="text-[11px] text-text-muted select-none">
                            {isCurrentOwner ? 'Workspace owner' : ''}
                          </span>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Invite Member Modal */}
      {isInviteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="invite-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <div className="bg-surface border border-border rounded-xl shadow-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-text-secondary" />
                <h3 id="invite-modal-title" className="text-sm font-medium text-text-primary">
                  Invite member to workspace
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsInviteOpen(false)}
                className="text-text-muted hover:text-text-primary p-1 rounded transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {inviteError && (
              <div className="p-2.5 rounded-md bg-danger/10 border border-danger/20 text-xs text-danger flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{inviteError}</span>
              </div>
            )}

            {inviteToken ? (
              <div className="space-y-3">
                <div className="p-3 rounded-md bg-success/10 border border-success/20 text-xs text-success flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Invitation created. Share the link or token below with the member.</span>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-text-secondary mb-1">
                    Invitation link
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={`${window.location.origin}/invite/${inviteToken}`}
                      className="w-full h-8 px-2.5 rounded-md bg-background border border-border text-xs text-text-primary font-mono select-all"
                    />
                    <SnippetCopyButton
                      value={`${window.location.origin}/invite/${inviteToken}`}
                      label="Copy"
                      onCopy={() => setInviteError(null)}
                      onCopyError={() => setInviteError('Could not copy the link. Select the link below and copy it manually.')}
                    />
                  </div>
                </div>
                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setIsInviteOpen(false);
                      setInviteToken(null);
                    }}
                    className="h-8 px-4 rounded bg-surface-hover hover:bg-surface-active text-text-primary text-xs font-medium transition-colors"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleInvite} className="space-y-4">
                <div>
                  <label htmlFor="invite-email" className="block text-xs font-medium text-text-secondary mb-1">
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
                    <input
                      id="invite-email"
                      type="email"
                      required
                      placeholder="teammate@company.com"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      className="w-full h-9 pl-8 pr-3 rounded-md bg-background border border-border text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="invite-role" className="block text-xs font-medium text-text-secondary mb-1">
                    Workspace role
                  </label>
                  <select
                    id="invite-role"
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                    className="w-full h-9 px-3 rounded-md bg-background border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
                  >
                    <option value="member">Member — standard access to issues, teams, projects</option>
                    <option value="admin">Admin — can manage settings, teams, and members</option>
                  </select>
                </div>

                <div className="pt-2 flex items-center justify-end gap-2 border-t border-border">
                  <button
                    type="button"
                    onClick={() => setIsInviteOpen(false)}
                    className="h-8 px-3 rounded-md text-xs text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={inviteSubmitting || !inviteEmail.trim()}
                    className="h-8 px-4 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    {inviteSubmitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Sending...</span>
                      </>
                    ) : (
                      <span>Send Invitation</span>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Remove Member or Revoke Invite Confirmation Modal */}
      {memberToRemove && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <div className="bg-surface border border-border rounded-xl shadow-xl max-w-sm w-full p-5 space-y-4">
            <div className="flex items-center gap-2 text-danger">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <h3 className="text-sm font-medium text-text-primary">
                {memberToRemove.status === 'invited' ? 'Revoke workspace invitation' : 'Remove workspace member'}
              </h3>
            </div>
            <p className="text-xs text-text-secondary leading-relaxed">
              {memberToRemove.status === 'invited' ? (
                <>
                  Are you sure you want to revoke the invitation for{' '}
                  <strong className="text-text-primary">
                    {memberToRemove.user?.email || memberToRemove.user?.name}
                  </strong>? The invitation link will be invalidated immediately.
                </>
              ) : (
                <>
                  Are you sure you want to remove{' '}
                  <strong className="text-text-primary">
                    {memberToRemove.user?.name || memberToRemove.user?.email}
                  </strong>{' '}
                  from {currentWorkspace?.name}? They will lose access to all teams, projects, and issues in this workspace.
                </>
              )}
            </p>
            <div className="pt-2 flex items-center justify-end gap-2 border-t border-border">
              <button
                type="button"
                onClick={() => setMemberToRemove(null)}
                className="h-8 px-3 rounded-md text-xs text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={removing}
                onClick={handleRemoveMember}
                className="h-8 px-4 rounded-md bg-danger hover:bg-danger/90 text-white text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {removing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{memberToRemove.status === 'invited' ? 'Revoking...' : 'Removing...'}</span>
                  </>
                ) : (
                  <span>{memberToRemove.status === 'invited' ? 'Revoke invitation' : 'Remove member'}</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default WorkspaceMembersView;
