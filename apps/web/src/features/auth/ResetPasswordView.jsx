import React, { useEffect, useState } from 'react';
import { Orbit, Loader2, Check } from 'lucide-react';
import supabase from '../../lib/supabaseClient.js';
import { useAuth } from './AuthContext.jsx';
import { Status, StatusIndicator, StatusLabel } from '../../components/kibo-ui/index.js';

function hasRecoveryParams() {
  if (typeof window === 'undefined') return false;
  const search = new URLSearchParams(window.location.search);
  const hash = window.location.hash || '';
  return (
    hash.includes('type=recovery') ||
    search.get('type') === 'recovery' ||
    Boolean(search.get('code'))
  );
}

function getInitialEmail() {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get('email') || '';
}

export function ResetPasswordView({ onComplete }) {
  const { user, resetPassword } = useAuth();
  const [mode, setMode] = useState(() =>
    hasRecoveryParams() || user ? 'update' : 'request'
  );
  const [email, setEmail] = useState(getInitialEmail);
  const [sent, setSent] = useState(false);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (user) {
      setMode('update');
    }
  }, [user]);

  useEffect(() => {
    const subscription = supabase?.auth?.onAuthStateChange?.((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setMode('update');
      }
    })?.data?.subscription;
    return () => subscription?.unsubscribe?.();
  }, []);

  const handleRequestReset = async (e) => {
    e.preventDefault();
    setError(null);
    if (!email.trim()) {
      setError('Please provide an email address.');
      return;
    }
    setLoading(true);
    try {
      await resetPassword(email.trim());
      setSent(true);
    } catch (err) {
      setError(err.message || 'Failed to send password reset link. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    setError(null);

    if (!password || password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        throw updateError;
      }
      setDone(true);
    } catch (err) {
      setError(err.message || 'Failed to update password. Please request a new reset link.');
    } finally {
      setLoading(false);
    }
  };

  const isUpdate = mode === 'update';

  return (
    <div className="auth-page min-h-screen bg-background flex flex-col justify-center items-center p-4 selection:bg-accent/30">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <div className="w-10 h-10 rounded-lg bg-surface border border-border flex items-center justify-center text-accent shadow-sm mb-3">
            <Orbit className="w-5 h-5 text-accent" />
          </div>
          <h1 className="text-lg font-medium tracking-tight text-text-primary">
            {isUpdate ? 'Set a new password' : 'Reset password'}
          </h1>
          <p className="text-xs text-text-muted mt-1 text-center">
            {isUpdate
              ? 'Choose a strong password for your Orbital account.'
              : 'Enter your email to receive password reset instructions.'}
          </p>
        </div>

        <div className="bg-surface border border-border rounded-lg p-6 shadow-sm">
          {error && (
            <Status status="danger" className="mb-4 w-full justify-start px-3 py-2 whitespace-normal">
              <StatusIndicator />
              <StatusLabel>{error}</StatusLabel>
            </Status>
          )}

          {isUpdate ? (
            done ? (
              <div className="space-y-4">
                <div className="p-3 rounded-md bg-surface-active/50 border border-border text-xs space-y-2">
                  <div className="flex items-center gap-2 text-success font-medium">
                    <Check className="w-3.5 h-3.5" />
                    <span>Password updated</span>
                  </div>
                  <p className="text-[11px] text-text-muted">
                    Your password has been reset. You can now sign in with your new password.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onComplete}
                  className="w-full h-9 rounded-md bg-accent hover:bg-accent-hover text-on-accent text-xs font-medium flex items-center justify-center transition-colors"
                >
                  Continue to sign in
                </button>
              </div>
            ) : (
              <form onSubmit={handleUpdatePassword} className="space-y-4">
                <div>
                  <label
                    htmlFor="new-password"
                    className="block text-xs font-medium text-text-secondary mb-1.5"
                  >
                    New password
                  </label>
                  <input
                    id="new-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    autoComplete="new-password"
                    className="w-full h-9 px-3 rounded-md bg-background border border-border text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label
                    htmlFor="confirm-password"
                    className="block text-xs font-medium text-text-secondary mb-1.5"
                  >
                    Confirm password
                  </label>
                  <input
                    id="confirm-password"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat your new password"
                    autoComplete="new-password"
                    className="w-full h-9 px-3 rounded-md bg-background border border-border text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-9 rounded-md bg-accent hover:bg-accent-hover disabled:opacity-50 text-on-accent text-xs font-medium flex items-center justify-center gap-2 transition-colors"
                >
                  {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Update password</span>
                </button>

                <button
                  type="button"
                  onClick={onComplete}
                  className="w-full h-8 rounded-md text-xs text-text-muted hover:text-text-primary hover:bg-surface-hover transition-colors"
                >
                  Back to sign in
                </button>
              </form>
            )
          ) : sent ? (
            <div className="space-y-4">
              <div className="p-3 rounded-md bg-surface-active/50 border border-border text-xs space-y-2">
                <Status status="completed" className="bg-transparent border-0 p-0">
                  <StatusIndicator />
                  <StatusLabel className="font-medium text-text-primary">
                    Password reset instructions sent
                  </StatusLabel>
                </Status>
                <p className="text-[11px] text-text-muted">
                  If an account exists for{' '}
                  <span className="font-mono text-text-primary">{email}</span>, you will receive an
                  email with instructions to reset your password.
                </p>
              </div>
              <button
                type="button"
                onClick={onComplete}
                className="w-full h-9 rounded-md bg-surface hover:bg-surface-hover text-text-primary border border-border text-xs font-medium flex items-center justify-center transition-colors"
              >
                Back to sign in
              </button>
            </div>
          ) : (
            <form onSubmit={handleRequestReset} className="space-y-4">
              <div>
                <label
                  htmlFor="reset-email"
                  className="block text-xs font-medium text-text-secondary mb-1.5"
                >
                  Email address
                </label>
                <input
                  id="reset-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full h-9 px-3 rounded-md bg-background border border-border text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-9 rounded-md bg-accent hover:bg-accent-hover disabled:opacity-50 text-on-accent text-xs font-medium flex items-center justify-center gap-2 transition-colors"
              >
                {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Send reset link</span>
              </button>

              <button
                type="button"
                onClick={onComplete}
                className="w-full h-8 rounded-md text-xs text-text-muted hover:text-text-primary hover:bg-surface-hover transition-colors"
              >
                Back to sign in
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default ResetPasswordView;
