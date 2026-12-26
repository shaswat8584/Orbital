import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { User, Moon, Sun, Monitor, Loader2, Check, Github, Unlink } from 'lucide-react';
import { useAuth } from '../auth/AuthContext.jsx';
import { api } from '../../lib/apiClient.js';
import supabase from '../../lib/supabaseClient.js';
import { applyTheme } from '../../lib/utils.js';
import { Pill, Status, StatusIndicator, StatusLabel } from '../../components/kibo-ui/index.js';

const GITHUB_LINK_KEY = 'orbital-github-profile-link';

async function getGithubProfile() {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  const identity = data?.user?.identities?.find((item) => item.provider === 'github');
  if (!identity) return null;

  const details = identity.identity_data || {};
  const username = details.user_name || details.preferred_username;
  if (!username) throw new Error('GitHub did not return a username. Enter your GitHub username to link it.');
  return {
    githubId: String(details.provider_id || identity.id),
    githubUsername: username,
    githubAvatar: details.avatar_url || null,
  };
}

export function UserProfileSettingsView() {
  const { user, updateProfile, checkAuth } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [theme, setTheme] = useState(user?.preferences?.theme || 'dark');
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState(null);
  const [ghLoading, setGhLoading] = useState(false);
  const [ghError, setGhError] = useState(null);
  const [ghUsernameInput, setGhUsernameInput] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const previewOrigin = useRef(null);

  // Consume only the callback initiated by this account in this tab.
  useEffect(() => {
    if (!user?.id || searchParams.get('githubProfile') !== 'link') return;
    const next = new URLSearchParams(searchParams);
    next.delete('githubProfile');
    setSearchParams(next, { replace: true });

    try {
      if (sessionStorage.getItem(GITHUB_LINK_KEY) !== user.id) return;
      sessionStorage.removeItem(GITHUB_LINK_KEY);
    } catch {
      setGhError('Allow session storage and try linking GitHub again.');
      return;
    }
    if (user.githubUsername) return;

    setGhLoading(true);
    getGithubProfile()
      .then(async (profile) => {
        if (!profile) throw new Error('GitHub authorization was incomplete. Try linking again.');
        await api.post('/integrations/github/profile', profile);
        await checkAuth();
      })
      .catch((err) => setGhError(err.message || 'GitHub linking failed. Try again.'))
      .finally(() => setGhLoading(false));
  }, [user?.id, user?.githubUsername, checkAuth, searchParams, setSearchParams]);

  useEffect(() => () => {
    if (previewOrigin.current) {
      applyTheme(previewOrigin.current);
      previewOrigin.current = null;
    }
  }, [user?.id]);

  // Sync state whenever user profile loads or changes user
  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setAvatarUrl(user.avatarUrl || '');
      setTheme(user.preferences?.theme || 'dark');
    }
  }, [user?.id]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;

    setSaving(true);
    setError(null);
    setSuccess(false);

    try {
      await updateProfile({
        name: name.trim(),
        avatarUrl: avatarUrl.trim() || null,
        preferences: { theme },
      });
      previewOrigin.current = null;
      try {
        localStorage.setItem('orbital-theme', theme);
      } catch {
        // The server has already saved the preference.
      }
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      if (previewOrigin.current) {
        applyTheme(previewOrigin.current);
        previewOrigin.current = null;
        setTheme(user.preferences?.theme || 'dark');
      }
      setError(err.message || 'Could not save the profile. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleSelectTheme = (selectedTheme) => {
    previewOrigin.current ??= document.documentElement.dataset.theme || user.preferences?.theme || 'dark';
    setTheme(selectedTheme);
    applyTheme(selectedTheme);
  };

  const handleLinkGithub = async () => {
    setGhLoading(true);
    setGhError(null);
    let linkingIdentity = false;
    try {
      const handle = ghUsernameInput.trim().replace(/^@/, '');
      if (handle) {
        await api.post('/integrations/github/profile', {
          githubUsername: handle,
        });
        await checkAuth?.();
        setGhUsernameInput('');
        return;
      }

      const profile = await getGithubProfile();
      if (profile) {
        await api.post('/integrations/github/profile', profile);
        await checkAuth();
        return;
      }

      const callback = new URL(window.location.href);
      callback.searchParams.set('githubProfile', 'link');
      sessionStorage.setItem(GITHUB_LINK_KEY, user.id);
      linkingIdentity = true;
      const { error: linkError } = await supabase.auth.linkIdentity({
        provider: 'github',
        options: { redirectTo: callback.href },
      });
      if (linkError) throw linkError;
    } catch (err) {
      if (linkingIdentity) sessionStorage.removeItem(GITHUB_LINK_KEY);
      setGhError(err.message || 'GitHub linking failed. Try again.');
    } finally {
      setGhLoading(false);
    }
  };

  const handleUnlinkGithub = async () => {
    setGhLoading(true);
    setGhError(null);
    try {
      await api.delete('/integrations/github/profile');
      await checkAuth?.();
    } catch (err) {
      setGhError(err.message || 'Failed to disconnect GitHub account.');
    } finally {
      setGhLoading(false);
    }
  };

  const initials = (name || user?.name || 'U')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-text-primary">Profile Settings</h1>
        <p className="text-xs text-text-secondary mt-1">
          Manage your personal details, avatar, and workspace theme preferences.
        </p>
      </div>

      <div className="bg-surface border border-border rounded-lg p-6">
        <div className="flex items-center gap-2 mb-4 pb-3 border-b border-border">
          <User className="w-4 h-4 text-accent" />
          <h2 className="text-sm font-semibold text-text-primary">Account Details</h2>
        </div>

        {error && (
          <Status status="danger" className="mb-4 w-full justify-start px-3 py-2 whitespace-normal">
            <StatusIndicator />
            <StatusLabel>{error}</StatusLabel>
          </Status>
        )}

        {success && (
          <Status status="completed" className="mb-4 w-full justify-start px-3 py-2 whitespace-normal">
            <StatusIndicator />
            <StatusLabel>Your profile has been saved successfully.</StatusLabel>
          </Status>
        )}

        <form onSubmit={handleSave} className="space-y-5">
          {/* Avatar Preview & URL */}
          <div className="flex items-start gap-4">
            <div className="relative">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={name || 'User avatar'}
                  className="w-14 h-14 rounded-full object-cover border border-border bg-surface-hover"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              ) : (
                <div className="w-14 h-14 rounded-xl bg-surface border border-border flex items-center justify-center text-text-primary font-mono text-base font-medium tabular-nums">
                  {initials}
                </div>
              )}
            </div>
            <div className="flex-1">
              <label htmlFor="profile-avatar" className="block text-xs font-medium text-text-secondary mb-1">
                Avatar image URL
              </label>
              <input
                id="profile-avatar"
                type="url"
                placeholder="https://example.com/avatar.png"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                className="w-full h-9 px-3 rounded-md bg-background border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
              />
              <p className="text-[11px] text-text-muted mt-1">
                Provide a direct link to an image file (PNG, JPG, or SVG).
              </p>
            </div>
          </div>

          {/* Full Name */}
          <div>
            <label htmlFor="profile-name" className="block text-xs font-medium text-text-secondary mb-1.5">
              Full name
            </label>
            <input
              id="profile-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-9 px-3 rounded-md bg-background border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
            />
          </div>

          {/* Email Address (read-only) */}
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <label className="block text-xs font-medium text-text-secondary">
                Email address
              </label>
              <Pill className="px-1.5 py-0 text-[10px]">Read-only</Pill>
            </div>
            <input
              type="email"
              disabled
              value={user?.email || ''}
              className="w-full h-9 px-3 rounded-md bg-surface-hover border border-border text-xs text-text-muted cursor-not-allowed select-none"
            />
            <p className="text-[11px] text-text-muted mt-1">
              Email address is used for authentication and notifications.
            </p>
          </div>

          {/* Theme Preferences */}
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-2">
              Interface theme
            </label>
            <div className="grid grid-cols-3 gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSelectTheme('dark')}
                className={`p-3.5 rounded-lg border text-left transition-colors flex flex-col gap-2 ${
                  theme === 'dark'
                    ? 'border-accent bg-surface-active text-text-primary'
                    : 'border-border bg-background hover:bg-surface-hover text-text-secondary'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <Moon className="w-4 h-4 text-accent" />
                  {theme === 'dark' && <Check className="w-3.5 h-3.5 text-accent" />}
                </div>
                <div>
                  <div className="text-xs font-medium text-text-primary">Dark</div>
                  <div className="text-[10px] text-text-muted">Low-light optimized</div>
                </div>
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => handleSelectTheme('light')}
                className={`p-3.5 rounded-lg border text-left transition-colors flex flex-col gap-2 ${
                  theme === 'light'
                    ? 'border-accent bg-surface-active text-text-primary'
                    : 'border-border bg-background hover:bg-surface-hover text-text-secondary'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <Sun className="w-4 h-4 text-warning" />
                  {theme === 'light' && <Check className="w-3.5 h-3.5 text-accent" />}
                </div>
                <div>
                  <div className="text-xs font-medium text-text-primary">Light</div>
                  <div className="text-[10px] text-text-muted">High-contrast bright</div>
                </div>
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => handleSelectTheme('system')}
                className={`p-3.5 rounded-lg border text-left transition-colors flex flex-col gap-2 ${
                  theme === 'system'
                    ? 'border-accent bg-surface-active text-text-primary'
                    : 'border-border bg-background hover:bg-surface-hover text-text-secondary'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <Monitor className="w-4 h-4 text-text-secondary" />
                  {theme === 'system' && <Check className="w-3.5 h-3.5 text-accent" />}
                </div>
                <div>
                  <div className="text-xs font-medium text-text-primary">System</div>
                  <div className="text-[10px] text-text-muted">Match OS preference</div>
                </div>
              </button>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="h-9 px-4 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Save profile</span>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Connected accounts */}
      <div className="bg-surface border border-border rounded-lg p-6 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-border">
          <Github className="w-4 h-4 text-text-primary" />
          <h2 className="text-sm font-medium text-text-primary">Connected accounts</h2>
        </div>

        {ghError && (
          <Status status="danger" className="w-full justify-start px-3 py-2 whitespace-normal">
            <StatusIndicator />
            <StatusLabel>{ghError}</StatusLabel>
          </Status>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-md bg-background border border-border flex items-center justify-center shrink-0">
              <Github className="w-4 h-4 text-text-primary" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-text-primary">GitHub</span>
                {user?.githubUsername ? (
                  <>
                    <Pill className="font-mono text-[11px] tabular-nums text-text-primary">
                      @{user.githubUsername}
                    </Pill>
                    <Status status="online">
                      <StatusIndicator />
                      <StatusLabel>Connected</StatusLabel>
                    </Status>
                  </>
                ) : (
                  <Status status="unstarted">
                    <StatusIndicator />
                    <StatusLabel>Not connected</StatusLabel>
                  </Status>
                )}
              </div>
              <p className="text-[11px] text-text-muted mt-0.5">
                Used to map issue assignees and comment authors across GitHub sync.
              </p>
            </div>
          </div>

          {user?.githubUsername ? (
            <button
              type="button"
              onClick={handleUnlinkGithub}
              disabled={ghLoading}
              className="h-8 px-3 rounded-md border border-border bg-background hover:bg-surface-hover text-xs font-medium text-danger inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {ghLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Unlink className="w-3.5 h-3.5" />
              )}
              <span>Disconnect</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={ghUsernameInput}
                onChange={(e) => setGhUsernameInput(e.target.value)}
                placeholder="Optional @username"
                aria-label="GitHub username"
                className="h-8 w-36 px-2.5 rounded-md bg-background border border-border font-mono text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
              />
              <button
                type="button"
                onClick={handleLinkGithub}
                disabled={ghLoading}
                className="h-8 px-3 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {ghLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Github className="w-3.5 h-3.5" />
                )}
                <span>Link GitHub</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default UserProfileSettingsView;
