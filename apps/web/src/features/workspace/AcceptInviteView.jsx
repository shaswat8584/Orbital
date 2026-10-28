import React, { useState } from 'react';
import { Orbit, Users, Check, AlertCircle, Loader2, ArrowRight } from 'lucide-react';
import { api } from '../../lib/apiClient.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { useWorkspace } from './WorkspaceContext.jsx';

export function AcceptInviteView({ token, onComplete, onDecline }) {
  const { user } = useAuth();
  const { fetchWorkspaces } = useWorkspace();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  const handleAccept = async () => {
    if (!token) return;
    setLoading(true);
    setError(null);

    try {
      await api.post('/workspaces/invitations/accept', { token });
      setSuccess(true);
      await fetchWorkspaces();
      setTimeout(() => {
        if (onComplete) onComplete();
      }, 1200);
    } catch (err) {
      setError(err.message || 'Invalid or expired invitation token.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col justify-center items-center p-4 selection:bg-accent/30 font-sans">
      <div className="w-full max-w-md">
        {/* Brand Header */}
        <div className="flex flex-col items-center mb-8">
          <div className="w-10 h-10 rounded-lg bg-surface border border-border flex items-center justify-center text-accent shadow-sm mb-3">
            <Orbit className="w-5 h-5 text-accent" />
          </div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-accent px-2 py-0.5 rounded-full bg-accent/10 border border-accent/20 mb-2">
            Workspace Invitation
          </span>
          <h1 className="text-xl font-semibold tracking-tight text-text-primary text-center">
            You&apos;ve Been Invited!
          </h1>
          <p className="text-xs text-text-muted mt-1 text-center">
            A teammate has invited you to collaborate on their Orbital workspace.
          </p>
        </div>

        {/* Card */}
        <div className="bg-surface border border-border rounded-xl p-6 shadow-xl space-y-5">
          {error && (
            <div className="p-3 rounded-lg bg-danger/10 border border-danger/20 text-xs text-danger flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Unable to accept invitation</p>
                <p className="text-[11px] opacity-90 mt-0.5">{error}</p>
              </div>
            </div>
          )}

          {success ? (
            <div className="p-4 rounded-lg bg-success/10 border border-success/20 text-xs text-success flex items-center justify-center gap-2">
              <Check className="w-4 h-4" />
              <span className="font-semibold">Invitation accepted! Redirecting to workspace...</span>
            </div>
          ) : (
            <>
              <div className="p-3.5 rounded-lg bg-background/50 border border-border flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-accent/15 border border-accent/30 flex items-center justify-center text-accent shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div className="truncate text-xs">
                  <p className="text-text-muted text-[11px]">Accepting as</p>
                  <p className="font-semibold text-text-primary truncate">
                    {user?.name} <span className="text-text-muted font-normal">({user?.email})</span>
                  </p>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <button
                  type="button"
                  onClick={handleAccept}
                  disabled={loading}
                  className="w-full h-9 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50 shadow-sm"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Accepting Invitation...</span>
                    </>
                  ) : (
                    <>
                      <span>Accept & Join Workspace</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onDecline}
                  disabled={loading}
                  className="w-full h-8 rounded-md bg-transparent hover:bg-surface-hover text-text-muted hover:text-text-secondary text-xs transition-colors"
                >
                  Decline or do this later
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default AcceptInviteView;

