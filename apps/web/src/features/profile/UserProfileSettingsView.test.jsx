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
});

afterEach(() => {
  delete user.githubUsername;
  delete document.documentElement.dataset.theme;
  sessionStorage.removeItem('orbital-github-profile-link');
});

it('saves a theme on click, without the profile form', async () => {
  const view = renderProfile();
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Not saved yet' } });
  fireEvent.click(screen.getByText('Ink light'));
  expect(document.documentElement.dataset.theme).toBe('ink-light');
  await waitFor(() => expect(updateProfile).toHaveBeenCalledWith({ preferences: { theme: 'ink-light' } }));
  view.unmount();
  expect(document.documentElement.dataset.theme).toBe('ink-light');
});

it('goes back to the saved theme and says so when saving fails', async () => {
  updateProfile.mockRejectedValueOnce(new Error('No connection.'));
  renderProfile();
  fireEvent.click(screen.getByText('Light'));
  expect(document.documentElement.dataset.theme).toBe('light');
  await screen.findByText('The theme was not saved. No connection.');
  expect(document.documentElement.dataset.theme).toBe('dark');
});

it('saves quick theme clicks in order and keeps the last one', async () => {
  let finishFirst;
  updateProfile.mockImplementationOnce(() => new Promise((resolve) => { finishFirst = resolve; }));
  renderProfile();
  fireEvent.click(screen.getByText('Light'));
  await waitFor(() => expect(updateProfile).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByText('Retro'));
  fireEvent.click(screen.getByText('Ink dark'));
  expect(updateProfile).toHaveBeenCalledTimes(1);
  finishFirst();
  await waitFor(() => expect(updateProfile).toHaveBeenCalledTimes(2));
  expect(updateProfile).toHaveBeenLastCalledWith({ preferences: { theme: 'ink-dark' } });
  expect(document.documentElement.dataset.theme).toBe('ink-dark');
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
