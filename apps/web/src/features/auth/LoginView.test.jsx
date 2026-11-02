import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { LoginView } from './LoginView.jsx';

const mockLogin = vi.fn();
const mockSignInWithOAuth = vi.fn();
const mockResetPassword = vi.fn();

vi.mock('./AuthContext.jsx', () => ({
  useAuth: () => ({
    login: mockLogin,
    signInWithOAuth: mockSignInWithOAuth,
    resetPassword: mockResetPassword,
  }),
}));

describe('LoginView - Forgot Password Flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders login form with "Forgot password?" action button', () => {
    render(<LoginView onSwitchToRegister={vi.fn()} />);

    expect(screen.getByText('Sign in to Orbital')).toBeInTheDocument();
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /forgot password\?/i })).toBeInTheDocument();
  });

  it('switches to reset password view when "Forgot password?" is clicked', () => {
    render(<LoginView onSwitchToRegister={vi.fn()} />);

    const forgotBtn = screen.getByRole('button', { name: /forgot password\?/i });
    fireEvent.click(forgotBtn);

    expect(screen.getByText('Reset password')).toBeInTheDocument();
    expect(
      screen.getByText(/enter your email to receive password reset instructions/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /send reset link/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /back to sign in/i })).toBeInTheDocument();
  });

  it('submits password reset request and displays quiet confirmation state', async () => {
    mockResetPassword.mockResolvedValueOnce({ success: true });
    render(<LoginView onSwitchToRegister={vi.fn()} />);

    // Enter email on login form first
    const emailInput = screen.getByLabelText(/email address/i);
    fireEvent.change(emailInput, { target: { value: 'engineer@orbital.dev' } });

    // Click forgot password
    fireEvent.click(screen.getByRole('button', { name: /forgot password\?/i }));

    // Verify email carried over
    const resetEmailInput = screen.getByLabelText(/email address/i);
    expect(resetEmailInput).toHaveValue('engineer@orbital.dev');

    // Click Send reset link
    fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));

    await waitFor(() => {
      expect(mockResetPassword).toHaveBeenCalledWith('engineer@orbital.dev');
    });

    expect(
      await screen.findByText('Password reset instructions sent')
    ).toBeInTheDocument();
    expect(screen.getByText(/engineer@orbital.dev/i)).toBeInTheDocument();

    // Clicking "Back to sign in" returns to login
    fireEvent.click(screen.getByRole('button', { name: /back to sign in/i }));
    expect(screen.getByText('Sign in to Orbital')).toBeInTheDocument();
  });

  it('shows error message if reset fails', async () => {
    mockResetPassword.mockRejectedValueOnce(new Error('Network error sending reset email'));
    render(<LoginView onSwitchToRegister={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /forgot password\?/i }));
    const resetEmailInput = screen.getByLabelText(/email address/i);
    fireEvent.change(resetEmailInput, { target: { value: 'fail@orbital.dev' } });

    fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));

    expect(
      await screen.findByText('Network error sending reset email')
    ).toBeInTheDocument();
  });
});
