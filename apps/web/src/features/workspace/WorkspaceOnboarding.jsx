import React, { useState } from 'react';
import { Orbit, Building2, Loader2, ArrowRight, Link, Check, AlertCircle } from 'lucide-react';
import { useWorkspace } from './WorkspaceContext.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { api } from '../../lib/apiClient.js';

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

export function WorkspaceOnboarding({ onSkip }) {
  const { createWorkspace, fetchWorkspaces } = useWorkspace();
  const { user, logout } = useAuth();

  const [mode, setMode] = useState('create'); // 'create' | 'join'
  const [name, setName] = useState('');
  const [inviteInput, setInviteInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;

    setLoading(true);
    setError(null);
    try {
      await createWorkspace({ name: name.trim() });
    } catch (err) {
      setError(err.message || 'Failed to initialize workspace');
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async (e) => {
    e.preventDefault();
    const token = extractToken(inviteInput);
    if (!token) {
      setError('Please enter a valid invitation token or link');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await api.post('/workspaces/invitations/accept', { token });
      setSuccess('Joined workspace successfully! Loading...');
      await fetchWorkspaces();
    } catch (err) {
      setError(err.message || 'Invalid or expired invitation token');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col justify-center items-center p-4 selection:bg-accent/30 font-sans">
      <div className="w-full max-w-md">
        {/* Brand Header */}
        <div className="flex flex-col items-center mb-6">
          <div className="w-10 h-10 rounded-lg bg-surface border border-border flex items-center justify-center text-accent shadow-sm mb-3">
            <Orbit className="w-5 h-5 text-accent" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-text-primary">
            Welcome to Orbital, {user?.name || 'Developer'}
          </h1>
          <p className="text-xs text-text-muted mt-1 text-center">
            Set up your workspace now or join an existing team.
          </p>
        </div>

        {/* Card */}
        <div className="bg-surface border border-border rounded-xl p-6 shadow-xl space-y-4">
          {/* Mode Switcher Tabs */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-background rounded-lg border border-border text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                setMode('create');
                setError(null);
              }}
              className={`py-1.5 rounded-md transition-all flex items-center justify-center gap-1.5 ${
                mode === 'create'
                  ? 'bg-surface text-text-primary shadow-sm border border-border'
                  : 'text-text-muted hover:text-text-secondary'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Create Workspace</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('join');
                setError(null);
              }}
              className={`py-1.5 rounded-md transition-all flex items-center justify-center gap-1.5 ${
                mode === 'join'
                  ? 'bg-surface text-text-primary shadow-sm border border-border'
                  : 'text-text-muted hover:text-text-secondary'
              }`}
            >
              <Link className="w-3.5 h-3.5" />
              <span>Join with Invite</span>
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-danger/10 border border-danger/20 text-xs text-danger flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="p-3 rounded-lg bg-success/10 border border-success/20 text-xs text-success flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          {mode === 'create' ? (
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label
                  className="block text-xs font-medium text-text-secondary mb-1.5"
                  htmlFor="onboarding-ws-name"
                >
                  Workspace name
                </label>
                <div className="relative">
                  <input
                    id="onboarding-ws-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Acme Engineering or Personal Projects"
                    className="w-full h-9 pl-9 pr-3 rounded-md bg-background border border-border text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors"
                  />
                  <Building2 className="w-4 h-4 text-text-muted absolute left-3 top-2.5" />
                </div>
                <p className="text-[11px] text-text-muted mt-1.5">
                  A default team named &quot;{name.trim() || 'your workspace'}&quot; will be created automatically.
                </p>
              </div>

              <button
                type="submit"
                disabled={loading || !name.trim()}
                className="w-full h-9 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Creating workspace...</span>
                  </>
                ) : (
                  <>
                    <span>Create workspace</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleJoin} className="space-y-4">
              <div>
                <label
                  className="block text-xs font-medium text-text-secondary mb-1.5"
                  htmlFor="onboarding-invite-token"
                >
                  Invitation link or code
                </label>
                <div className="relative">
                  <input
                    id="onboarding-invite-token"
                    type="text"
                    required
                    value={inviteInput}
                    onChange={(e) => setInviteInput(e.target.value)}
                    placeholder="Paste full invite link or token here..."
                    className="w-full h-9 pl-9 pr-3 rounded-md bg-background border border-border text-xs text-text-primary placeholder:text-text-muted font-mono text-[11px] focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors"
                  />
                  <Link className="w-4 h-4 text-text-muted absolute left-3 top-2.5" />
                </div>
                <p className="text-[11px] text-text-muted mt-1">
                  Ask your workspace owner or admin for their invitation link.
                </p>
              </div>

              <button
                type="submit"
                disabled={loading || !inviteInput.trim()}
                className="w-full h-9 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Joining workspace...</span>
                  </>
                ) : (
                  <>
                    <span>Join Workspace</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* Skip Option */}
          {onSkip && (
            <div className="pt-2 border-t border-border/60 text-center">
              <button
                type="button"
                onClick={onSkip}
                className="text-xs text-text-muted hover:text-text-primary transition-colors underline underline-offset-4"
              >
                Skip for now — explore account without a workspace
              </button>
            </div>
          )}
        </div>

        {/* Footer Logout */}
        <div className="mt-4 text-center">
          <button
            onClick={logout}
            className="text-xs text-text-muted hover:text-text-secondary transition-colors"
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}

export default WorkspaceOnboarding;
