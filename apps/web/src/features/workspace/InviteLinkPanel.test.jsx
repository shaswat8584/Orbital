import React from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InviteLinkPanel } from './InviteLinkPanel.jsx';
import { api } from '../../lib/apiClient.js';

vi.mock('../../lib/apiClient.js', () => ({ api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }));

const address = () => screen.getByLabelText('Invite link address').value;

beforeEach(() => vi.resetAllMocks());

it('creates, replaces and turns off the workspace link', async () => {
  api.get.mockResolvedValue({ link: null });
  api.post.mockResolvedValueOnce({ link: { token: 'first' } }).mockResolvedValueOnce({ link: { token: 'second' } });
  api.delete.mockResolvedValue({ link: null });
  render(<InviteLinkPanel workspaceId="ws" />);

  fireEvent.click(await screen.findByText('Create link'));
  await waitFor(() => expect(address()).toBe(`${window.location.origin}/invite/first`));
  expect(api.post).toHaveBeenCalledWith('/workspaces/ws/invite-link');

  // Both changes break the current link, so they ask first.
  fireEvent.click(screen.getByText('Reset'));
  expect(api.post).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText('Replace link'));
  await waitFor(() => expect(address()).toContain('/invite/second'));

  fireEvent.click(screen.getByText('Turn off'));
  fireEvent.click(screen.getByText('Turn off link'));
  expect(await screen.findByText('Create link')).toBeInTheDocument();
});

it('uses the project link and can retry after a failure', async () => {
  api.get.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce({ link: { token: 'abc' } });
  render(<InviteLinkPanel workspaceId="ws" projectId="p1" />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Offline');
  expect(screen.queryByText('Create link')).toBeNull();
  fireEvent.click(screen.getByText('Retry'));
  await waitFor(() => expect(address()).toContain('/invite/abc'));
  expect(api.get).toHaveBeenLastCalledWith('/workspaces/ws/projects/p1/invite-link');
});
