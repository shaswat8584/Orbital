import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ResetPasswordView } from './ResetPasswordView.jsx';

const mockUpdateUser = vi.fn();
const mockResetPassword = vi.fn();
let mockAuthState = { user: null, resetPassword: (...args) => mockResetPassword(...args) };

vi.mock('./AuthContext.jsx', () => ({
  useAuth: () => mockAuthState,
}));

vi.mock('../../lib/supabaseClient.js', () => ({
  default: {
    auth: {
      updateUser: (...args) => mockUpdateUser(...args),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  },
}));

describe('ResetPasswordView', () => {
  beforeEach(() => {
    mockUpdateUser.mockReset();
    mockResetPassword.mockReset();
    mockAuthState = { user: null, resetPassword: (...args) => mockResetPassword(...args) };
    window.history.replaceState({}, '', '/reset-password');
  });

  it('sends password reset instructions when visited without a recovery link', async () => {
    mockResetPassword.mockResolvedValueOnce({ success: true });
    window.history.replaceState({}, '', '/reset-password?email=engineer%40orbital.dev');
    const onComplete = vi.fn();

    render(<ResetPasswordView onComplete={onComplete} />);

    expect(screen.getByText('Reset password')).toBeInTheDocument();
    const emailInput = screen.getByLabelText(/Email address/i);
    expect(emailInput).toHaveValue('engineer@orbital.dev');

    fireEvent.click(screen.getByRole('button', { name: /Send reset link/i }));

    await waitFor(() => {
      expect(mockResetPassword).toHaveBeenCalledWith('engineer@orbital.dev');
    });
    expect(await screen.findByText('Password reset instructions sent')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Back to sign in/i }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('shows error message when sending reset email fails', async () => {
    mockResetPassword.mockRejectedValueOnce(new Error('Network error sending reset email'));

    render(<ResetPasswordView onComplete={vi.fn()} />);

    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'fail@orbital.dev' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Send reset link/i }));

    expect(await screen.findByText('Network error sending reset email')).toBeInTheDocument();
  });

  it('shows a mismatch error when passwords do not match in recovery mode', async () => {
    window.history.replaceState({}, '', '/reset-password#type=recovery');
    render(<ResetPasswordView onComplete={vi.fn()} />);

    fireEvent.change(screen.getByLabelText(/New password/i), {
      target: { value: 'StrongPass123!' },
    });
    fireEvent.change(screen.getByLabelText(/Confirm password/i), {
      target: { value: 'DifferentPass123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Update password/i }));

    expect(await screen.findByText('Passwords do not match.')).toBeInTheDocument();
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });

  it('calls supabase.auth.updateUser and displays success state in recovery mode', async () => {
    mockAuthState = { user: { id: 'u1' }, resetPassword: (...args) => mockResetPassword(...args) };
    mockUpdateUser.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    const onComplete = vi.fn();

    render(<ResetPasswordView onComplete={onComplete} />);

    fireEvent.change(screen.getByLabelText(/New password/i), {
      target: { value: 'StrongPass123!' },
    });
    fireEvent.change(screen.getByLabelText(/Confirm password/i), {
      target: { value: 'StrongPass123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Update password/i }));

    await waitFor(() => {
      expect(mockUpdateUser).toHaveBeenCalledWith({ password: 'StrongPass123!' });
    });

    expect(await screen.findByText('Password updated')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Continue to sign in/i }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
