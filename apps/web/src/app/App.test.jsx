import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { App } from './App.jsx';

vi.mock('../lib/supabaseClient.js', () => ({
  default: { auth: {
    getSession: async () => ({ data: {} }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signInWithPassword: async () => ({ error: true }),
    signInWithOAuth: async () => ({ data: {} }),
  } },
}));

describe('App & Authentication Routing', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/');
    vi.stubGlobal(
      'fetch',
      vi.fn((url) => {
        if (url.includes('/auth/me')) {
          // Unauthenticated by default
          return Promise.resolve({
            ok: false,
            status: 401,
            json: () =>
              Promise.resolve({
                error: { code: 'UNAUTHORIZED', message: 'Not logged in' },
              }),
          });
        }
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: {} }),
        });
      })
    );
  });

  it.each(['overview', 'projects', 'teams'])('preserves the existing workspace route /%s', async (slug) => {
    window.history.replaceState({}, '', '/' + slug);
    fetch.mockImplementation(async (url) => {
      let data = [];
      if (url.endsWith('/auth/me')) data = { user: { id: 'u1', name: 'Ada' } };
      if (url.endsWith('/workspaces')) data = [
        { id: 'first', slug: 'first', name: 'First' },
        { id: 'second', slug, name: 'Existing workspace' },
      ];
      return { ok: true, json: async () => ({ data }) };
    });
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Existing workspace' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/' + slug);
  });

  it.each(['password', 'social'])('resumes a Pinout picker after %s sign-in', async (method) => {
    window.history.replaceState({}, '', '/pinout/settings/integrations?github=pick&tab=gh#picker=test123');
    let signedIn = false;
    fetch.mockImplementation(async (url) => {
      let data = [];
      if (url.endsWith('/auth/login')) signedIn = true;
      if (url.endsWith('/auth/me') || url.endsWith('/auth/login')) {
        data = { user: signedIn ? { id: 'u1', name: 'Ada' } : null };
      }
      if (url.endsWith('/workspaces')) data = [
        { id: 'a', slug: 'orbital', name: 'Orbital', role: 'owner' },
        { id: 'b', slug: 'pinout', name: 'Pinout', role: 'owner' },
      ];
      if (url.includes('/available-installations')) data = {
        installations: [{ installationId: '123', accountLogin: 'tester', accountType: 'User' }],
      };
      return { ok: true, json: async () => ({ data }) };
    });
    const app = render(<App />);
    await screen.findByText('Sign in to Orbital');
    if (method === 'social') {
      fireEvent.click(screen.getByRole('button', { name: /Google/i }));
      app.unmount();
      signedIn = true;
      window.history.replaceState({}, '', '/');
      render(<App />);
    } else {
      fireEvent.change(screen.getByLabelText(/Email address/i), { target: { value: 'test@example.org' } });
      fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'test-only' } });
      fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    }
    expect(await screen.findByText('Select a GitHub account to link')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/pinout/settings/integrations');
    expect(window.location.search).toBe('?tab=gh');
    expect(sessionStorage.getItem('orbital_oauth_return')).toBeNull();
    expect(window.location.hash).toBe('');
    const [[url, options], ...rest] = fetch.mock.calls.filter(([target]) => target.includes('/available-installations'));
    expect(rest).toEqual([]);
    expect(url).toMatch(/\/workspaces\/b\/integrations\/github\/available-installations$/);
    expect(options.headers['X-Github-Picker']).toBe('test123');
  });

  it('reports a rejected password without repeating the fallback request', async () => {
    render(<App />);
    await screen.findByText('Sign in to Orbital');
    fetch.mockResolvedValue({ ok: false, status: 401, json: async () => ({ error: { message: 'Login rejected' } }) });
    fireEvent.change(screen.getByLabelText(/Email address/i), { target: { value: 'test@example.org' } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'test-only' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Login rejected')).toBeInTheDocument();
    expect(fetch.mock.calls.filter(([url]) => url.endsWith('/auth/login'))).toHaveLength(1);
  });

  it.each(['/privacy-policy', '/delete-account'])('opens %s without signing in', async (path) => {
    window.history.replaceState({}, '', path);
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/Privacy policy|Delete your/);
    expect(window.location.pathname).toBe(path);
    expect(screen.queryByText('Sign in to Orbital')).not.toBeInTheDocument();
  });

  it('renders login view by default when unauthenticated', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Sign in to Orbital')).toBeInTheDocument();
    });

    expect(screen.getByLabelText(/Email address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Password/i)).toBeInTheDocument();
  });

  it.each([
    ['accept', [], /Accept & Join Orbit/],
    ['decline', [{ id: 'other', name: 'Other', slug: 'other', role: 'owner' }], /^Decline$/],
  ])('recovers from pending invitation load and %s failures', async (action, workspaces, buttonName) => {
    const invite = { id: 'inv-1', role: 'member', workspace: { id: 'ws-1', name: 'Orbit', slug: 'orbit' } };
    let firstLoad = true;
    const failure = { ok: false, status: 503, json: async () => ({ error: { message: 'Please retry.' } }) };
    fetch.mockImplementation(async (url) => {
      let data = [];
      if (url.endsWith('/auth/me')) data = { user: { id: 'u1', name: 'Ada' } };
      if (url.endsWith('/workspaces')) data = workspaces;
      if (url.endsWith('/invitations/my-pending')) {
        if (firstLoad) {
          firstLoad = false;
          return failure;
        }
        data = [invite];
      }
      if (url.endsWith(`/invitations/pending/inv-1/${action}`)) return failure;
      return { ok: true, json: async () => ({ data }) };
    });
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Reload invitations' }));
    fireEvent.click(await screen.findByRole('button', { name: buttonName }));
    expect(await screen.findByRole('alert')).toHaveTextContent(`Could not ${action} the invitation to Orbit`);
    expect(screen.getByRole('button', { name: buttonName })).toBeEnabled();
  });

  it('opens the project after a new person joins with its link from the register page', async () => {
    window.history.replaceState({}, '', '/register?token=abc123');
    const workspace = { id: 'ws-1', slug: 'orbit', name: 'Orbit', role: 'member' };
    let joined = false;
    fetch.mockImplementation(async (url) => {
      let data = [];
      if (url.endsWith('/auth/me')) data = { user: { id: 'u1', name: 'Ada' } };
      if (url.endsWith('/workspaces')) data = joined ? [workspace] : [];
      if (url.endsWith('/invitations/abc123')) data = { kind: 'link', workspace, project: { id: 'p1', name: 'Rover' }, role: 'member' };
      if (url.endsWith('/invitations/accept')) {
        joined = true;
        data = { membership: { workspace, project: { id: 'p1' } } };
      }
      return { ok: true, json: async () => ({ data }) };
    });
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /Accept & Join Orbit/ }));
    await waitFor(() => expect(screen.queryByText('Join Rover')).toBeNull());
    await screen.findByRole('navigation');
    expect(window.location.pathname).toBe('/orbit/projects/p1');
  });

  it('refreshes expired invitations and keeps the reason visible', async () => {
    let loads = 0;
    fetch.mockImplementation(async (url) => {
      let data = [];
      if (url.endsWith('/auth/me')) data = { user: { id: 'u1', name: 'Ada' } };
      if (url.endsWith('/invitations/my-pending') && ++loads === 1) {
        data = [{ id: 'inv-1', role: 'member', workspace: { id: 'ws-1', name: 'Orbit' } }];
      }
      if (url.endsWith('/accept')) {
        return { ok: false, status: 409, json: async () => ({ error: { message: 'Invitation expired' } }) };
      }
      return { ok: true, json: async () => ({ data }) };
    });
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /Accept & Join Orbit/ }));
    await waitFor(() => expect(loads).toBe(2));
    expect(screen.getByRole('alert')).toHaveTextContent('Invitation expired');
    expect(screen.queryByRole('button', { name: /Accept & Join Orbit/ })).toBeNull();
  });

  it('switches to register screen when user clicks Create account', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Sign in to Orbital')).toBeInTheDocument();
    });

    const createAccountButton = screen.getByText('Create account');
    fireEvent.click(createAccountButton);

    await waitFor(() => {
      expect(screen.getByText('Create your Orbital account')).toBeInTheDocument();
      expect(screen.getByLabelText(/Full name/i)).toBeInTheDocument();
    });
  });

  it('switches back to login when user clicks Sign in from register view', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Sign in to Orbital')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Create account'));
    await waitFor(() => {
      expect(screen.getByText('Create your Orbital account')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Sign in'));
    await waitFor(() => {
      expect(screen.getByText('Sign in to Orbital')).toBeInTheDocument();
    });
  });
});
