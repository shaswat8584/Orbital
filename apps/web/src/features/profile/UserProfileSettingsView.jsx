import React, { useState, useEffect } from 'react';
import { User, Moon, Sun, Monitor, Loader2, Check } from 'lucide-react';
import { useAuth } from '../auth/AuthContext.jsx';
import { Pill, Status, StatusIndicator, StatusLabel } from '../../components/kibo-ui/index.js';

export function UserProfileSettingsView() {
  const { user, updateProfile } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [theme, setTheme] = useState(user?.preferences?.theme || 'dark');
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState(null);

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
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      setError(err.message || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleSelectTheme = (selectedTheme) => {
    setTheme(selectedTheme);
    document.documentElement.setAttribute('data-theme', selectedTheme === 'system' ? 'dark' : selectedTheme);
    localStorage.setItem('orbital-theme', selectedTheme);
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
    </div>
  );
}

export default UserProfileSettingsView;
