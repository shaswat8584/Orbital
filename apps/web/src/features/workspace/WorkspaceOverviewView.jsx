import React, { useState } from 'react';
import {
  Users,
  FolderKanban,
  ListTodo,
  Shield,
  ArrowRight,
  Orbit,
  Building2,
  Link,
  Plus,
  Loader2,
  AlertCircle,
  Check,
  X,
} from 'lucide-react';
import {
  Status,
  StatusIndicator,
  StatusLabel,
  Pill,
} from '../../components/kibo-ui/index.js';
import { useWorkspace } from './WorkspaceContext.jsx';
import { isWorkspaceAdmin } from '../../lib/access.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { api } from '../../lib/apiClient.js';
import { WorkspaceCreateModal } from './WorkspaceCreateModal.jsx';
import { extractInviteToken } from '../../lib/inviteUtils.js';
import { BannerDecor, CardArt, PeekingCat, PixelSprite } from '../../components/common/ThemeDecor.jsx';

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
    const token = extractInviteToken(inviteInput);
    if (!token) return;

    setJoinLoading(true);
    setJoinError(null);
    try {
      const { membership } = await api.post('/workspaces/invitations/accept', { token });
      setJoinSuccess('Joined workspace successfully');
      await fetchWorkspaces({ selectWorkspaceId: membership?.workspaceId });
      onNavigate(membership?.workspace?.slug ? `/${membership.workspace.slug}` : 'overview');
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
            <Orbit className="w-6 h-6" />
          </div>

          <Pill variant="accent" className="mb-2">
            Account ready
          </Pill>

          <h1 className="text-2xl font-medium tracking-tight text-text-primary mt-2">
            Get started with Orbital
          </h1>
          <p className="text-xs text-text-muted max-w-md mx-auto mt-1 leading-relaxed">
            You are logged in as <span className="text-text-primary font-medium">{user?.email}</span>. You can create your own workspace or join a teammate&apos;s existing team workspace using an invite link.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-6">
            <button
              onClick={() => setCreateModalOpen(true)}
              className="w-full sm:w-auto h-9 px-4 rounded-md bg-accent hover:bg-accent-hover text-on-accent text-xs font-medium flex items-center justify-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Create new workspace</span>
            </button>
            <button
              onClick={() => {
                setJoinModalOpen(true);
                setJoinError(null);
              }}
              className="w-full sm:w-auto h-9 px-4 rounded-md bg-surface hover:bg-surface-hover border border-border text-xs text-text-primary font-medium flex items-center justify-center gap-2 transition-colors"
            >
              <Link className="w-4 h-4 text-text-muted" />
              <span>Join with invite code</span>
            </button>
            <button
              onClick={() => onNavigate('profile')}
              className="w-full sm:w-auto h-9 px-3 rounded-md bg-transparent hover:bg-surface-hover text-xs text-text-muted hover:text-text-primary transition-colors"
            >
              My profile & preferences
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
          onWorkspaceReady={(ws) => onNavigate(ws?.slug ? `/${ws.slug}` : 'overview')}
          onClose={() => setCreateModalOpen(false)}
        />

        {joinModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm transition-opacity">
            <div className="bg-surface border border-border rounded-xl w-full max-w-md p-6 shadow-xl relative space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-border">
                <div className="flex items-center gap-2">
                  <Link className="w-4 h-4 text-text-secondary" />
                  <h3 className="text-sm font-medium text-text-primary">Join a workspace</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setJoinModalOpen(false)}
                  className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-hover transition-colors"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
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
                    className="h-8 px-4 rounded-md bg-accent hover:bg-accent-hover text-on-accent text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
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
      <div data-tint="sky" data-window="Mission log" className="bg-surface border border-border rounded-lg p-6 relative overflow-hidden">
        <BannerDecor />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Status status="online">
                <StatusIndicator />
                <StatusLabel>Workspace active</StatusLabel>
              </Status>
              <Pill className="capitalize bg-background">
                Role: {currentWorkspace?.role}
              </Pill>
            </div>
            <h1 className="text-2xl font-medium tracking-tight text-text-primary">
              {currentWorkspace?.name}
            </h1>
            <p className="text-xs text-text-secondary">
              Logged in as <span className="text-text-primary font-medium">{user?.name}</span> ({user?.email})
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => onNavigate('members')}
              className="h-8 px-3.5 rounded-md bg-accent hover:bg-accent-hover text-on-accent text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <Users className="w-3.5 h-3.5" />
              <span>{isWorkspaceAdmin(currentWorkspace) ? 'Invite members' : 'View members'}</span>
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
      <div className="folder-row stagger grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          onClick={() => onNavigate('issues')}
          data-tint="lavender"
          data-folder="Issues"
          className="theme-card bg-surface border border-border rounded-lg p-5 hover:border-accent/40 transition-colors cursor-pointer group flex flex-col justify-between"
        >
          <PixelSprite name="parcel" className="folder-art" />
          <PeekingCat sheet="checklist" />
          <CardArt kind="issues" />
          <div>
            <div className="w-8 h-8 rounded-md bg-accent/10 border border-accent/20 flex items-center justify-center text-accent mb-3">
              <ListTodo className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-text-primary group-hover:text-accent transition-colors">
              Issue tracking
            </h3>
            <p className="text-xs text-text-muted mt-1">
              Linear-style fast issue creation, customizable statuses, and structured workflows.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs text-text-secondary">
            <span>Core workflow</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:text-accent transition-colors" />
          </div>
        </div>

        <div
          onClick={() => onNavigate('projects')}
          data-tint="mint"
          data-folder="Projects"
          className="theme-card bg-surface border border-border rounded-lg p-5 hover:border-accent/40 transition-colors cursor-pointer group flex flex-col justify-between"
        >
          <PixelSprite name="rocket" className="folder-art" />
          <PeekingCat sheet="chart" />
          <CardArt kind="projects" />
          <div>
            <div className="w-8 h-8 rounded-md bg-background border border-border flex items-center justify-center text-text-secondary mb-3">
              <FolderKanban className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-medium text-text-primary group-hover:text-accent transition-colors">
              Projects
            </h3>
            <p className="text-xs text-text-muted mt-1">
              Track project initiatives, owners, and progress calculated from associated issues.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs text-text-secondary">
            <span>Initiatives</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:text-accent transition-colors" />
          </div>
        </div>

        <div
          onClick={() => onNavigate('members')}
          data-tint="cream"
          data-folder="People"
          className="theme-card bg-surface border border-border rounded-lg p-5 hover:border-accent/40 transition-colors cursor-pointer group flex flex-col justify-between"
        >
          <PixelSprite name="letter" className="folder-art" />
          <PeekingCat sheet="letter" />
          <CardArt kind="people" />
          <div>
            <div className="w-8 h-8 rounded-md bg-background border border-border flex items-center justify-center text-text-secondary mb-3">
              <Shield className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-medium text-text-primary group-hover:text-accent transition-colors">
              Access & roles
            </h3>
            <p className="text-xs text-text-muted mt-1">
              Multi-tenant security boundaries isolating workspace members and permissions.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs text-text-secondary">
            <span>Members & permissions</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:text-accent transition-colors" />
          </div>
        </div>
      </div>

      {/* Workspace Details Card */}
      <div className="bg-surface border border-border rounded-lg p-5">
        <h3 className="text-xs font-medium text-text-muted mb-3">
          Workspace details
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="bg-background/50 border border-border rounded-md p-3">
            <div className="text-text-muted">Slug identifier</div>
            <div className="mt-1.5">
              <Pill className="font-mono tabular-nums bg-surface text-text-primary">
                {currentWorkspace?.slug}
              </Pill>
            </div>
          </div>
          <div className="bg-background/50 border border-border rounded-md p-3">
            <div className="text-text-muted">Membership role</div>
            <div className="mt-1.5">
              <Pill className="capitalize bg-surface text-text-primary">
                {currentWorkspace?.role}
              </Pill>
            </div>
          </div>
          <div className="bg-background/50 border border-border rounded-md p-3">
            <div className="text-text-muted">Data isolation</div>
            <div className="mt-1.5">
              <Status status="online">
                <StatusIndicator />
                <StatusLabel>Enforced by server</StatusLabel>
              </Status>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default WorkspaceOverviewView;
