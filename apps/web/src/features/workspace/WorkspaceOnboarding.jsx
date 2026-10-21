import React, { useState } from 'react';
import { Orbit, Building2, Loader2, ArrowRight } from 'lucide-react';
import { useWorkspace } from './WorkspaceContext.jsx';
import { useAuth } from '../auth/AuthContext.jsx';

export function WorkspaceOnboarding() {
  const { createWorkspace } = useWorkspace();
  const { user, logout } = useAuth();
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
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

  return (
    <div className="min-h-screen bg-background flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <div className="w-10 h-10 rounded-lg bg-surface border border-border flex items-center justify-center text-accent shadow-sm mb-3">
            <Orbit className="w-5 h-5 text-accent" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-text-primary">
            Welcome to Orbital, {user?.name}
          </h1>
          <p className="text-xs text-text-muted mt-1 text-center">
            Create your first workspace to start organizing teams and tracking work.
          </p>
        </div>

        <div className="bg-surface border border-border rounded-lg p-6 shadow-sm">
          {error && (
            <div className="mb-4 p-3 rounded-md bg-danger/10 border border-danger/20 text-xs text-danger">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1.5" htmlFor="onboarding-ws-name">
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
                  className="w-full h-9 pl-9 pr-3 rounded-md bg-background border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors"
                />
                <Building2 className="w-4 h-4 text-text-muted absolute left-3 top-2.5" />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !name.trim()}
              className="w-full h-9 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed mt-2"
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
        </div>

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
