import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from '../../lib/apiClient.js';
import supabase from '../../lib/supabaseClient.js';
import { UserProfileSettingsView } from './UserProfileSettingsView.jsx';

const user = { id: 'u1', name: 'Ada', preferences: { theme: 'dark' } };
const updateProfile = vi.fn();
const checkAuth = vi.fn();
vi.mock('../auth/AuthContext.jsx', () => ({
  useAuth: () => ({ user, updateProfile, checkAuth }),
}));
vi.mock('../../lib/apiClient.js', () => ({ api: { post: vi.fn(), delete: vi.fn() } }));
vi.mock('../../lib/supabaseClient.js', () => ({
  default: { auth: { getUser: vi.fn(), linkIdentity: vi.fn() } },
}));

function renderProfile(path = '/settings/profile') {
  return render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <UserProfileSettingsView />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  document.documentElement.dataset.theme = 'dark';
  localStorage.setItem('orbital-theme', 'dark');
});

afterEach(() => {
  delete user.githubUsername;
  delete document.documentElement.dataset.theme;
  localStorage.removeItem('orbital-theme');
  sessionStorage.removeItem('orbital-github-profile-link');
});

it('rolls back a preview on exit or save failure and persists a successful save', async () => {
  const first = renderProfile();
  fireEvent.click(screen.getByText('Light'));
  expect(document.documentElement.dataset.theme).toBe('light');
  expect(localStorage.getItem('orbital-theme')).toBe('dark');
  first.unmount();
  expect(document.documentElement.dataset.theme).toBe('dark');

  const second = renderProfile();
  updateProfile.mockRejectedValueOnce(new Error('Save failed'));
  fireEvent.click(screen.getByText('Light'));
  fireEvent.click(screen.getByText('Save profile'));
  await screen.findByText('Save failed');
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(localStorage.getItem('orbital-theme')).toBe('dark');
  fireEvent.click(screen.getByText('Light'));
  fireEvent.click(screen.getByText('Save profile'));
  await waitFor(() => expect(localStorage.getItem('orbital-theme')).toBe('light'));
  second.unmount();
  expect(document.documentElement.dataset.theme).toBe('light');
});

it('respects disconnect across visits and supports explicit relinking', async () => {
  user.githubUsername = 'ada';
  supabase.auth.getUser.mockResolvedValue({
    data: { user: { identities: [{ provider: 'github', id: '42', identity_data: { user_name: 'ada' } }] } },
  });
  const first = renderProfile();
  fireEvent.click(screen.getByText('Disconnect'));
  await waitFor(() => expect(checkAuth).toHaveBeenCalled());
  expect(api.delete).toHaveBeenCalledWith('/integrations/github/profile');
  first.unmount();
  delete user.githubUsername;
  renderProfile('/settings/profile?githubProfile=link');
  expect(supabase.auth.getUser).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Link GitHub'));
  await waitFor(() => expect(api.post).toHaveBeenCalledWith(
    '/integrations/github/profile',
    expect.objectContaining({ githubUsername: 'ada', githubId: '42' })
  ));
});

it('completes an explicit GitHub OAuth return only once', async () => {
  supabase.auth.getUser.mockResolvedValueOnce({ data: { user: { identities: [] } } });
  supabase.auth.linkIdentity.mockResolvedValueOnce({ error: null });
  const first = renderProfile();
  fireEvent.click(screen.getByText('Link GitHub'));
  await waitFor(() => expect(supabase.auth.linkIdentity).toHaveBeenCalledWith({
    provider: 'github',
    options: { redirectTo: expect.stringContaining('githubProfile=link') },
  }));
  first.unmount();
  supabase.auth.getUser.mockResolvedValue({
    data: { user: { identities: [{ provider: 'github', id: '42', identity_data: { user_name: 'ada' } }] } },
  });
  const callback = '/settings/profile?githubProfile=link';
  const returned = renderProfile(callback);
  await waitFor(() => expect(checkAuth).toHaveBeenCalled());
  returned.unmount();
  renderProfile(callback);
  expect(supabase.auth.getUser).toHaveBeenCalledTimes(2);
  expect(api.post).toHaveBeenCalledTimes(1);
});
