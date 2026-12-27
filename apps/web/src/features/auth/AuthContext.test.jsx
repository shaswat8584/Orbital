import React from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { api } from '../../lib/apiClient.js';
import supabase from '../../lib/supabaseClient.js';
import { AuthProvider, useAuth } from './AuthContext.jsx';

vi.mock('../../lib/apiClient.js', () => ({ api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));
vi.mock('../../lib/supabaseClient.js', () => ({
  default: {
    auth: {
      signUp: vi.fn(),
      signOut: vi.fn(async () => ({ error: null })),
      getSession: vi.fn(async () => ({ data: { session: null } })),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
  },
}));

const user = { id: 'u1', name: 'Ada' };
const wrapper = ({ children }) => <MemoryRouter><AuthProvider>{children}</AuthProvider></MemoryRouter>;

async function start() {
  const { result } = renderHook(useAuth, { wrapper });
  await waitFor(() => expect(result.current.loading).toBe(false));
  return result;
}

beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockRejectedValue(Object.assign(new Error('Signed out'), { status: 401 }));
});

it('does not sign in a new account until its email is confirmed', async () => {
  supabase.auth.signUp.mockResolvedValue({ data: { user, session: null }, error: null });
  const auth = await start();
  let result;
  await act(async () => { result = await auth.current.register('Ada', 'ada@example.com', 'secret'); });
  expect(result).toEqual({ requiresEmailConfirmation: true });
  expect(auth.current.user).toBeNull();
  expect(api.post).not.toHaveBeenCalled();
});

it('respects the confirmation requirement when sign-up goes through the API', async () => {
  supabase.auth.signUp.mockResolvedValue({ data: {}, error: new Error('Unavailable') });
  api.post.mockResolvedValue({ user, requiresEmailConfirmation: true });
  const auth = await start();
  await act(async () => { await auth.current.register('Ada', 'ada@example.com', 'secret'); });
  expect(auth.current.user).toBeNull();
});

it('keeps the person signed in when the server cannot be reached', async () => {
  api.get.mockResolvedValue({ user });
  const auth = await start();
  await waitFor(() => expect(auth.current.user).toEqual(user));
  api.get.mockRejectedValue(new Error('Network error'));
  await act(async () => { await auth.current.checkAuth(); });
  expect(auth.current.user).toEqual(user);
  api.get.mockRejectedValue(Object.assign(new Error('Expired'), { status: 401 }));
  await act(async () => { await auth.current.checkAuth(); });
  expect(auth.current.user).toBeNull();
});

it('reports a sign-out that the server did not receive, until it succeeds', async () => {
  api.get.mockResolvedValue({ user });
  const auth = await start();
  api.post.mockRejectedValueOnce(new Error('Network error')).mockResolvedValue({});
  await act(async () => { await auth.current.logout(); });
  expect([auth.current.user, auth.current.signOutFailed]).toEqual([null, true]);
  await act(async () => { await auth.current.logout(); });
  expect(auth.current.signOutFailed).toBe(false);
  expect(supabase.auth.signOut).toHaveBeenCalledTimes(2);
});
