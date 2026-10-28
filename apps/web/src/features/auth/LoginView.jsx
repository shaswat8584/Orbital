import React, { useState } from 'react';
import { Orbit, Loader2, ArrowRight } from 'lucide-react';
import { useAuth } from './AuthContext.jsx';

export function LoginView({ onSwitchToRegister, invitePreview }) {
  const { login } = useAuth();
  const [email, setEmail] = useState(() => invitePreview?.email || '');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!email || !password) {
      setError('Please provide both email and password.');
      return;
    }

    setLoading(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message || 'Login failed. Please verify your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col justify-center items-center p-4 selection:bg-accent/30">
      <div className="w-full max-w-sm">
        {/* Orbital Brand Header */}
        <div className="flex flex-col items-center mb-8">
          <div className="w-10 h-10 rounded-lg bg-surface border border-border flex items-center justify-center text-accent shadow-sm mb-3">
            <Orbit className="w-5 h-5 text-accent" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-text-primary">Sign in to Orbital</h1>
          <p className="text-xs text-text-muted mt-1 text-center">
            Welcome back. Enter your credentials to continue.
          </p>
        </div>

        {/* Login Form Card */}
        <div className="bg-surface border border-border rounded-lg p-6 shadow-sm">
          {invitePreview?.workspace?.name && (
            <div className="mb-4 p-3 rounded-md bg-accent/10 border border-accent/20 text-xs">
              <p className="font-semibold text-accent">
                Invited to {invitePreview.workspace.name}
              </p>
              <p className="text-[11px] text-text-muted mt-0.5">
                Sign in to your account to automatically join this workspace.
              </p>
            </div>
          )}

          {error && (
            <div className="mb-4 p-3 rounded-md bg-danger/10 border border-danger/20 text-xs text-danger">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1.5" htmlFor="login-email">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full h-9 px-3 rounded-md bg-background border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-text-secondary" htmlFor="login-password">
                  Password
                </label>
              </div>
              <input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full h-9 px-3 rounded-md bg-background border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-9 rounded-md bg-accent hover:bg-accent-hover active:bg-accent text-white text-xs font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed mt-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <span>Sign in</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </form>
        </div>

        {/* Switch to Register */}
        <div className="mt-5 text-center text-xs text-text-secondary">
          Don&apos;t have an account?{' '}
          <button
            onClick={onSwitchToRegister}
            className="text-accent hover:text-accent-hover font-medium underline underline-offset-4"
          >
            Create account
          </button>
        </div>
      </div>
    </div>
  );
}

export default LoginView;
