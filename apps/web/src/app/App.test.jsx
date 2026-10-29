import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { App } from './App.jsx';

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

  it('renders login view by default when unauthenticated', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Sign in to Orbital')).toBeInTheDocument();
    });

    expect(screen.getByLabelText(/Email address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Password/i)).toBeInTheDocument();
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
