import React, { useState, useEffect, useCallback } from 'react';
import { Users, UserPlus, Shield, Loader2, Mail } from 'lucide-react';
import { api } from '../../lib/apiClient.js';
import { useWorkspace } from './WorkspaceContext.jsx';

export function WorkspaceMembersView() {
  const { currentWorkspace } = useWorkspace();
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [inviting, setInviting] = useState(false);
  const [inviteSuccess, setInviteSuccess] = useState(null);
  const [error, setError] = useState(null);

  const fetchMembers = useCallback(async () => {
    if (!currentWorkspace?.id) return;
    setLoading(true);
    try {
      const data = await api.get(`/workspaces/${currentWorkspace.id}/members`);
      setMembers(data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [currentWorkspace?.id]);

  useEffect(() => {
    fetchMembers();
  }, [fetchMembers]);

  const handleInvite = async (e) => {
    e.preventDefault();
    if (!inviteEmail) return;

    setInviting(true);
    setError(null);
    setInviteSuccess(null);
    try {
      await api.post(`/workspaces/${currentWorkspace.id}/invitations`, {
        email: inviteEmail.trim(),
        role: inviteRole,
      });
      setInviteSuccess(`Invitation sent to ${inviteEmail}`);
      setInviteEmail('');
      await fetchMembers();
    } catch (err) {
      setError(err.message || 'Failed to send invitation');
    } finally {
      setInviting(false);
    }
  };

  const isOwnerOrAdmin = currentWorkspace?.role === 'owner' || currentWorkspace?.role === 'admin';

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-text-primary">Workspace Members</h1>
        <p className="text-xs text-text-secondary mt-1">
          Manage member access, roles, and invitations for {currentWorkspace?.name}.
        </p>
      </div>

      {/* Invite Member Section (Owner & Admin only) */}
      {isOwnerOrAdmin && (
        <div className="bg-surface border border-border rounded-lg p-5">
          <div className="flex items-center gap-2 mb-3">
            <UserPlus className="w-4 h-4 text-accent" />
            <h2 className="text-sm font-semibold text-text-primary">Invite Team Member</h2>
          </div>

          {error && (
            <div className="mb-3 p-2.5 rounded-md bg-danger/10 border border-danger/20 text-xs text-danger">
              {error}
            </div>
          )}
          {inviteSuccess && (
            <div className="mb-3 p-2.5 rounded-md bg-success/10 border border-success/20 text-xs text-success">
              {inviteSuccess}
            </div>
          )}

          <form onSubmit={handleInvite} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="colleague@company.com"
                className="w-full h-9 pl-9 pr-3 rounded-md bg-background border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent"
              />
              <Mail className="w-4 h-4 text-text-muted absolute left-3 top-2.5" />
            </div>

            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              className="h-9 px-3 rounded-md bg-background border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
            >
              <option value="member">Member</option>
              <option value="admin">Admin</option>
            </select>

            <button
              type="submit"
              disabled={inviting || !inviteEmail}
              className="h-9 px-4 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 shrink-0"
            >
              {inviting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Inviting...</span>
                </>
              ) : (
                <span>Send invitation</span>
              )}
            </button>
          </form>
        </div>
      )}

      {/* Members List Table */}
      <div className="bg-surface border border-border rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-text-secondary uppercase tracking-wider">
            <Users className="w-4 h-4 text-accent" />
            <span>Active & Invited Members ({members.length})</span>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-text-muted flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-accent" />
            <span>Loading members...</span>
          </div>
        ) : members.length === 0 ? (
          <div className="p-8 text-center text-xs text-text-muted">No members found.</div>
        ) : (
          <div className="divide-y divide-border">
            {members.map((member) => (
              <div
                key={member.id}
                className="px-5 py-3 flex items-center justify-between hover:bg-surface-hover/50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-accent/15 border border-accent/30 flex items-center justify-center text-accent text-xs font-semibold">
                    {member.user?.name ? member.user.name.slice(0, 2).toUpperCase() : 'U'}
                  </div>
                  <div>
                    <div className="text-xs font-medium text-text-primary flex items-center gap-2">
                      <span>{member.user?.name || 'Invited User'}</span>
                      {member.status === 'invited' && (
                        <span className="px-1.5 py-0.2 rounded text-[10px] bg-warning/15 text-warning border border-warning/30 font-normal">
                          Invited
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-text-muted">{member.user?.email}</div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1 text-xs text-text-secondary bg-surface-active px-2.5 py-1 rounded border border-border capitalize">
                    <Shield className="w-3 h-3 text-accent" />
                    <span>{member.role}</span>
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default WorkspaceMembersView;
