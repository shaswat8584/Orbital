import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ResetPasswordView } from './ResetPasswordView.jsx';

const mockUpdateUser = vi.fn();

vi.mock('../../lib/supabaseClient.js', () => ({
  default: {
    auth: {
      updateUser: (...args) => mockUpdateUser(...args),
    },
  },
}));

describe('ResetPasswordView', () => {
  beforeEach(() => {
    mockUpdateUser.mockReset();
  });

  it('shows a mismatch error when passwords do not match', async () => {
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

  it('calls supabase.auth.updateUser and displays success state', async () => {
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
