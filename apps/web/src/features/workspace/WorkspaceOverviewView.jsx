import React, { useState } from 'react';
import {
  Users,
  FolderKanban,
  ListTodo,
  Shield,
  ArrowRight,
  Sparkles,
  Orbit,
  Building2,
  Link,
  Plus,
  Loader2,
  AlertCircle,
  Check,
} from 'lucide-react';
import { useWorkspace } from './WorkspaceContext.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { api } from '../../lib/apiClient.js';
import { WorkspaceCreateModal } from './WorkspaceCreateModal.jsx';

function extractToken(input) {
  const trimmed = (input || '').trim();
  if (trimmed.includes('token=')) {
    try {
      const url = new window.URL(trimmed.startsWith('http') ? trimmed : `http://localhost/${trimmed}`);
      return url.searchParams.get('token') || trimmed;
    } catch {
      const match = trimmed.match(/token=([a-zA-Z0-9_-]+)/);
      return match ? match[1] : trimmed;
    }
  }
  return trimmed;
}

export function WorkspaceOverviewView({ onNavigate }) {
  const { currentWorkspace, fetchWorkspaces } = useWorkspace();
  const { user } = useAuth();
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const [joinLoading, setJoinLoading] = useState(false);
  const [joinError, setJoinError] = useState(null);
  const [joinSuccess, setJoinSuccess] = useState(null);

  const handleJoin = async (e) => {
    e.preventDefault();
    const token = extractToken(inviteInput);
    if (!token) return;

    setJoinLoading(true);
    setJoinError(null);
    try {
      await api.post('/workspaces/invitations/accept', { token });
      setJoinSuccess('Joined workspace successfully!');
      await fetchWorkspaces();
      setTimeout(() => {
        setJoinModalOpen(false);
        setInviteInput('');
        setJoinSuccess(null);
      }, 1000);
    } catch (err) {
      setJoinError(err.message || 'Invalid or expired invitation token');
    } finally {
      setJoinLoading(false);
    }
  };

  // Zero-Workspace State
  if (!currentWorkspace) {
    return (
      <div className="max-w-3xl mx-auto space-y-6 pt-6">
        <div className="bg-surface border border-border rounded-xl p-8 text-center shadow-lg relative overflow-hidden">
          <div className="w-12 h-12 rounded-xl bg-accent/15 border border-accent/30 text-accent flex items-center justify-center mx-auto mb-4">
            <Orbit className="w-6 h-6 animate-[spin_12s_linear_infinite]" />
          </div>

          <span className="text-[11px] font-semibold uppercase tracking-wider text-accent px-2.5 py-0.5 rounded-full bg-accent/10 border border-accent/20">
            Account Ready
          </span>

          <h1 className="text-2xl font-bold tracking-tight text-text-primary mt-2">
            Welcome to Orbital, {user?.name}
          </h1>
          <p className="text-xs text-text-muted max-w-md mx-auto mt-1 leading-relaxed">
            You are logged in as <span className="text-text-primary font-medium">{user?.email}</span>. You can create your own workspace or join a teammate&apos;s existing team workspace using an invite link.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-6">
            <button
              onClick={() => setCreateModalOpen(true)}
              className="w-full sm:w-auto h-9 px-4 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Create New Workspace</span>
            </button>
            <button
              onClick={() => {
                setJoinModalOpen(true);
                setJoinError(null);
              }}
              className="w-full sm:w-auto h-9 px-4 rounded-md bg-surface hover:bg-surface-hover border border-border text-xs text-text-primary font-medium flex items-center justify-center gap-2 transition-colors"
            >
              <Link className="w-4 h-4 text-accent" />
              <span>Join with Invite Code</span>
            </button>
            <button
              onClick={() => onNavigate('profile')}
              className="w-full sm:w-auto h-9 px-3 rounded-md bg-transparent hover:bg-surface-hover text-xs text-text-muted hover:text-text-primary transition-colors"
            >
              My Profile & Preferences
            </button>
          </div>
        </div>

        {/* Informative Guidance */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-5 bg-surface border border-border rounded-lg space-y-2">
            <div className="w-8 h-8 rounded-lg bg-accent/10 text-accent flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-text-primary">Starting a project?</h3>
            <p className="text-xs text-text-muted leading-relaxed">
              Create a workspace to set up custom workflow statuses, project roadmaps, and invite teammates with role-based access.
            </p>
          </div>

          <div className="p-5 bg-surface border border-border rounded-lg space-y-2">
            <div className="w-8 h-8 rounded-lg bg-accent/10 text-accent flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-text-primary">Invited by a teammate?</h3>
            <p className="text-xs text-text-muted leading-relaxed">
              Ask your workspace admin for their 7-day invitation link or token, and click &quot;Join with Invite Code&quot; above.
            </p>
          </div>
        </div>

        {/* Modals */}
        <WorkspaceCreateModal
          isOpen={createModalOpen}
          onClose={() => setCreateModalOpen(false)}
        />

        {joinModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
            <div className="bg-surface border border-border rounded-xl w-full max-w-md p-6 shadow-2xl relative space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-border">
                <div className="flex items-center gap-2">
                  <Link className="w-4 h-4 text-accent" />
                  <h3 className="text-sm font-semibold text-text-primary">Join a Workspace</h3>
                </div>
                <button
                  onClick={() => setJoinModalOpen(false)}
                  className="text-text-muted hover:text-text-primary text-xs"
                >
                  ✕
                </button>
              </div>

              {joinError && (
                <div className="p-2.5 rounded-md bg-danger/10 border border-danger/20 text-xs text-danger flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{joinError}</span>
                </div>
              )}

              {joinSuccess && (
                <div className="p-2.5 rounded-md bg-success/10 border border-success/20 text-xs text-success flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{joinSuccess}</span>
                </div>
              )}

              <form onSubmit={handleJoin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">
                    Invitation link or token
                  </label>
                  <input
                    type="text"
                    required
                    value={inviteInput}
                    onChange={(e) => setInviteInput(e.target.value)}
                    placeholder="Paste invite link or token here..."
                    className="w-full h-9 px-3 rounded-md bg-background border border-border text-xs text-text-primary font-mono placeholder:text-text-muted focus:outline-none focus:border-accent"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setJoinModalOpen(false)}
                    className="h-8 px-3 rounded-md text-xs text-text-muted hover:text-text-primary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={joinLoading || !inviteInput.trim()}
                    className="h-8 px-4 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    {joinLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowRight className="w-3.5 h-3.5" />}
                    <span>Join Workspace</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Active Workspace State
  return (
    <div className="max-w-5xl space-y-8">
      {/* Welcome Banner */}
      <div className="bg-surface border border-border rounded-lg p-6 relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-accent flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> Workspace Active
              </span>
              <span className="text-border">•</span>
              <span className="text-xs text-text-muted capitalize">Role: {currentWorkspace?.role}</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-text-primary">
              {currentWorkspace?.name}
            </h1>
            <p className="text-xs text-text-secondary">
              Logged in as <span className="text-text-primary font-medium">{user?.name}</span> ({user?.email})
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => onNavigate('members')}
              className="h-8 px-3.5 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Invite members</span>
            </button>
            <button
              onClick={() => onNavigate('settings')}
              className="h-8 px-3 rounded-md bg-surface-hover hover:bg-surface-active border border-border text-xs text-text-secondary hover:text-text-primary transition-colors"
            >
              Settings
            </button>
          </div>
        </div>
      </div>

      {/* Feature Navigation Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          onClick={() => onNavigate('issues')}
          className="bg-surface border border-border rounded-lg p-5 hover:border-accent/40 transition-colors cursor-pointer group flex flex-col justify-between"
        >
          <div>
            <div className="w-8 h-8 rounded-md bg-accent/10 border border-accent/20 flex items-center justify-center text-accent mb-3">
              <ListTodo className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-text-primary group-hover:text-accent transition-colors">
              Issue Tracking
            </h3>
            <p className="text-xs text-text-muted mt-1">
              Linear-style fast issue creation, customizable statuses, and keyboard shortcuts.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs text-text-secondary">
            <span>Core Workflow</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>

        <div
          onClick={() => onNavigate('projects')}
          className="bg-surface border border-border rounded-lg p-5 hover:border-accent/40 transition-colors cursor-pointer group flex flex-col justify-between"
        >
          <div>
            <div className="w-8 h-8 rounded-md bg-accent/10 border border-accent/20 flex items-center justify-center text-accent mb-3">
              <FolderKanban className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-text-primary group-hover:text-accent transition-colors">
              Projects
            </h3>
            <p className="text-xs text-text-muted mt-1">
              Track project initiatives, owners, and progress calculated from associated issues.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs text-text-secondary">
            <span>Initiatives</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>

        <div
          onClick={() => onNavigate('members')}
          className="bg-surface border border-border rounded-lg p-5 hover:border-accent/40 transition-colors cursor-pointer group flex flex-col justify-between"
        >
          <div>
            <div className="w-8 h-8 rounded-md bg-accent/10 border border-accent/20 flex items-center justify-center text-accent mb-3">
              <Shield className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-text-primary group-hover:text-accent transition-colors">
              Access & Roles
            </h3>
            <p className="text-xs text-text-muted mt-1">
              Multi-tenant security boundaries isolating workspace members and permissions.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs text-text-secondary">
            <span>Members & Permissions</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>
      </div>

      {/* Workspace Details Card */}
      <div className="bg-surface border border-border rounded-lg p-5">
        <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-3">
          Workspace Details
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="bg-background/50 border border-border rounded p-3">
            <div className="text-text-muted">Slug Identifier</div>
            <div className="font-mono text-text-primary font-medium mt-1">
              {currentWorkspace?.slug}
            </div>
          </div>
          <div className="bg-background/50 border border-border rounded p-3">
            <div className="text-text-muted">Membership Role</div>
            <div className="text-text-primary capitalize font-medium mt-1">
              {currentWorkspace?.role}
            </div>
          </div>
          <div className="bg-background/50 border border-border rounded p-3">
            <div className="text-text-muted">Data Isolation</div>
            <div className="text-success font-medium mt-1 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-success"></span>
              Enforced by Server
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default WorkspaceOverviewView;
