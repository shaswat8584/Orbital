import React, { useState, useEffect } from 'react';
import { Orbit, Users, Check, AlertCircle, Loader2, ArrowRight, Building, Shield, UserCheck } from 'lucide-react';
import { Pill } from '../../components/kibo-ui/index.js';
import { api } from '../../lib/apiClient.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { InviteSigns } from './InviteSigns.jsx';
import { useWorkspace } from './WorkspaceContext.jsx';

export function AcceptInviteView({ token, onComplete, onDecline }) {
  const { user } = useAuth();
  const { fetchWorkspaces } = useWorkspace();
  const [pendingAction, setPendingAction] = useState(null);
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    let isMounted = true;
    if (!token) {
      setPreviewLoading(false);
      setError('No invitation token provided.');
      return;
    }

    setPreviewLoading(true);
    api
      .get(`/workspaces/invitations/${token}`)
      .then((data) => {
        if (isMounted) {
          setPreview(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err.message || 'Invalid or expired invitation token.');
        }
      })
      .finally(() => {
        if (isMounted) {
          setPreviewLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [token]);

  const handleAccept = async () => {
    if (!token) return;
    setPendingAction('accept');
    setError(null);

    try {
      const res = await api.post('/workspaces/invitations/accept', { token });
      setSuccess(true);
      const workspace = res?.membership?.workspace || res?.workspace || preview?.workspace;
      const workspaces = await fetchWorkspaces({ selectWorkspaceId: workspace.id });
      const joined = workspaces?.find((ws) => ws.id === workspace.id) || workspace;
      const projectId = res?.membership?.project?.id;
      onComplete?.(projectId ? { ...joined, projectId } : joined);
    } catch (err) {
      setError(err.message || 'Invalid or expired invitation token.');
    } finally {
      setPendingAction(null);
    }
  };

  const handleDecline = async () => {
    setPendingAction('decline');
    setError(null);
    try {
      await api.post(`/workspaces/invitations/pending/${preview.id}/decline`);
      onDecline();
    } catch (err) {
      setError(err.message || 'Could not decline the invitation. Try again.');
    } finally {
      setPendingAction(null);
    }
  };

  const isEmailMismatch =
    preview?.email &&
    user?.email &&
    preview.email.toLowerCase() !== user.email.toLowerCase();

  return (
    <div className="auth-page min-h-screen bg-background flex flex-col justify-center items-center p-4 selection:bg-accent/30 font-sans">
      <div className="w-full max-w-md">
        {/* Brand Header */}
        <div className="flex flex-col items-center mb-8">
          <div className="w-10 h-10 rounded-lg bg-surface border border-border flex items-center justify-center text-accent shadow-sm mb-3">
            <Orbit className="w-5 h-5 text-accent" />
          </div>
          <Pill variant="accent" className="mb-2">
            Workspace invitation
          </Pill>
          <h1 className="text-xl font-medium tracking-tight text-text-primary text-center">
            {preview?.workspace?.name ? `Join ${preview.project?.name || preview.workspace.name}` : "Workspace invitation"}
          </h1>
          <p className="text-xs text-text-muted mt-1 text-center">
            {preview?.inviter?.name || preview?.inviter?.email
              ? `${preview.inviter.name || preview.inviter.email} has invited you to collaborate on ${preview.project ? `this project in ${preview.workspace.name}` : 'their Orbital workspace'}.`
              : 'A teammate has invited you to collaborate on their Orbital workspace.'}
          </p>
        </div>

        {/* Card */}
        <div className="bg-surface border border-border rounded-xl p-6 shadow-md space-y-5">
          {previewLoading ? (
            <div className="py-8 flex flex-col items-center justify-center gap-2 text-text-muted">
              <Loader2 className="w-5 h-5 animate-spin text-accent" />
              <span className="text-xs">Loading invitation details...</span>
            </div>
          ) : (
            <>
              {error && (
                <div className="p-3 rounded-lg bg-danger/10 border border-danger/20 text-xs text-danger flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Invitation error</p>
                    <p className="text-[11px] opacity-90 mt-0.5">{error}</p>
                  </div>
                </div>
              )}

              {success ? (
                <div className="p-4 rounded-lg bg-success/10 border border-success/20 text-xs text-success flex items-center justify-center gap-2">
                  <Check className="w-4 h-4" />
                  <span className="font-medium">Invitation accepted. Redirecting to workspace...</span>
                </div>
              ) : (
                <>
                  {preview?.workspace && (
                    <div className="p-3.5 rounded-lg bg-surface-hover/50 border border-border space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Building className="w-4 h-4 text-accent" />
                          <span className="font-semibold text-xs text-text-primary">
                            {preview.workspace.name}
                          </span>
                        </div>
                        <Pill className="font-mono tabular-nums text-[11px] bg-surface text-text-muted">
                          orbital.app/{preview.workspace.slug}
                        </Pill>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-text-secondary pt-1.5 border-t border-border/50">
                        <div className="flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5 text-text-muted" />
                          <span>
                            Invited by <strong className="text-text-primary">{preview.inviter?.name || preview.inviter?.email || 'Admin'}</strong>
                          </span>
                        </div>
                        <Pill className="capitalize bg-surface">
                          <Shield className="w-3 h-3 text-accent" />
                          <span>{preview.role || 'member'}</span>
                        </Pill>
                      </div>
                    </div>
                  )}

                  <div className="p-3.5 rounded-lg bg-background/50 border border-border flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-surface border border-border flex items-center justify-center text-accent shrink-0">
                      <Users className="w-4 h-4" />
                    </div>
                    <div className="truncate text-xs">
                      <p className="text-text-muted text-[11px]">Accepting as</p>
                      <p className="font-medium text-text-primary truncate">
                        {user?.name} <span className="text-text-muted font-normal">({user?.email})</span>
                      </p>
                    </div>
                  </div>

                  {isEmailMismatch && (
                    <div className="p-2.5 rounded-md bg-warning/10 border border-warning/20 text-[11px] text-warning">
                      Sign in as <strong>{preview.email}</strong> to respond to this invitation.
                    </div>
                  )}

                  {preview && !isEmailMismatch && (
                    <InviteSigns
                      question={pendingAction === 'accept'
                        ? 'Accepting invitation...'
                        : pendingAction === 'decline'
                          ? 'Declining invitation...'
                          : `Join ${preview.project?.name || preview.workspace?.name || 'this workspace'}?`}
                      canDecline={preview.kind !== 'link'}
                      picked={pendingAction}
                      disabled={Boolean(pendingAction)}
                      onAccept={handleAccept}
                      onDecline={handleDecline}
                    />
                  )}

                  <div className="space-y-2 pt-2">
                    <button
                      type="button"
                      onClick={handleAccept}
                      disabled={Boolean(pendingAction) || !preview || isEmailMismatch}
                      className="invite-choice w-full h-9 rounded-md bg-accent hover:bg-accent-hover text-on-accent text-xs font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50 shadow-sm"
                    >
                      {pendingAction === 'accept' ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Accepting invitation...</span>
                        </>
                      ) : (
                        <>
                          <span>Accept & Join {preview?.workspace?.name ? preview.workspace.name : 'Workspace'}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>

                    {preview && preview.kind !== 'link' && !isEmailMismatch && (
                      <button
                        type="button"
                        onClick={handleDecline}
                        disabled={Boolean(pendingAction)}
                        className="invite-choice w-full h-8 rounded-md text-text-secondary hover:bg-surface-hover text-xs transition-colors disabled:opacity-50"
                      >
                        {pendingAction === 'decline' ? 'Declining invitation…' : 'Decline invitation'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onDecline}
                      disabled={Boolean(pendingAction)}
                      className="w-full h-8 rounded-md bg-transparent hover:bg-surface-hover text-text-muted hover:text-text-secondary text-xs transition-colors"
                    >
                      Decide later
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default AcceptInviteView;
