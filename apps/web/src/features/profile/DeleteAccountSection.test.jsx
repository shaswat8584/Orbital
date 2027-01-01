import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { api } from '../../lib/apiClient.js';
import { DeleteAccountSection } from './DeleteAccountSection.jsx';

const logout = vi.fn(() => Promise.resolve());
vi.mock('../auth/AuthContext.jsx', () => ({
  useAuth: () => ({ user: { id: 'u1', email: 'ada@example.com' }, logout }),
}));
vi.mock('../../lib/apiClient.js', () => ({ api: { delete: vi.fn() } }));

const assign = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(window, 'location', { value: { ...window.location, assign }, writable: true });
});

function openForm() {
  render(<DeleteAccountSection />);
  fireEvent.click(screen.getByRole('button', { name: 'Delete account' }));
  return screen.getByLabelText(/to confirm/);
}

it('only deletes after the account email is typed', async () => {
  api.delete.mockResolvedValueOnce({ deleted: true });
  const input = openForm();
  const submit = screen.getByRole('button', { name: 'Delete my account' });
  expect(submit).toBeDisabled();

  fireEvent.change(input, { target: { value: 'ADA@example.com ' } });
  expect(submit).toBeEnabled();
  fireEvent.click(submit);

  await waitFor(() => expect(assign).toHaveBeenCalledWith('/delete-account?done=1'));
  expect(api.delete).toHaveBeenCalledWith('/auth/me', { body: { email: 'ADA@example.com' } });
  expect(logout).toHaveBeenCalled();
});

it('lists the workspaces that need a new owner and stays signed in', async () => {
  const error = Object.assign(new Error('You are the only owner of a workspace.'), {
    code: 'OWNS_SHARED_WORKSPACES',
    details: [{ id: 'w1', name: 'Moon Bakery', slug: 'moon-bakery' }],
  });
  api.delete.mockRejectedValueOnce(error);
  const input = openForm();
  fireEvent.change(input, { target: { value: 'ada@example.com' } });
  fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }));

  expect(await screen.findByText('Moon Bakery')).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('only owner');
  expect(logout).not.toHaveBeenCalled();
  expect(assign).not.toHaveBeenCalled();
});
