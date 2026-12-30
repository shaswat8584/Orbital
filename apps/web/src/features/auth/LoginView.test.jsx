import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LoginView } from './LoginView.jsx';

const mockLogin = vi.fn();
const mockSignInWithOAuth = vi.fn();

vi.mock('./AuthContext.jsx', () => ({
  useAuth: () => ({
    login: mockLogin,
    signInWithOAuth: mockSignInWithOAuth,
  }),
}));

describe('LoginView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders login form with link to /reset-password', () => {
    render(
      <MemoryRouter>
        <LoginView onSwitchToRegister={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.getByText('Sign in to Orbital')).toBeInTheDocument();
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();

    const forgotLink = screen.getByRole('link', { name: /forgot password\?/i });
    expect(forgotLink).toHaveAttribute('href', '/reset-password');
  });

  it('carries entered email into the /reset-password link query string', () => {
    render(
      <MemoryRouter>
        <LoginView onSwitchToRegister={vi.fn()} />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'engineer@orbital.dev' },
    });

    const forgotLink = screen.getByRole('link', { name: /forgot password\?/i });
    expect(forgotLink).toHaveAttribute(
      'href',
      '/reset-password?email=engineer%40orbital.dev'
    );
  });
});
