import React from 'react';
import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { api } from '../../lib/apiClient.js';
import { ProjectDetailView } from './ProjectDetailView.jsx';

vi.mock('../../lib/apiClient.js', () => ({ api: { get: vi.fn() } }));
vi.mock('../workspace/WorkspaceContext.jsx', () => ({ useWorkspace: () => ({}) }));

it('retains loaded issues on failure and retries the same next page', async () => {
  api.get.mockResolvedValueOnce({ id: 'p', name: 'Orbit', teamId: 'engineering' })
    .mockResolvedValueOnce({ data: [{ id: '1', title: 'First' }], pagination: { page: 1, totalPages: 2, total: 2 } })
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce({ data: [{ id: '2', title: 'Last' }], pagination: { page: 2, totalPages: 2, total: 2 } });
  render(<ProjectDetailView projectId="p" />);
  fireEvent.click(await screen.findByText('Load more issues'));
  fireEvent.click(await screen.findByText('Retry'));
  await screen.findByText('Last');
  expect(screen.getByText('First')).toBeInTheDocument();
  expect(screen.queryByText('Load more issues')).toBeNull();
  expect(api.get).toHaveBeenLastCalledWith('/projects/p/issues?page=2');
});

it('does not display a project belonging to another team', async () => {
  api.get.mockResolvedValueOnce({ id: 'p', name: 'Other project', teamId: 'sales' })
    .mockResolvedValueOnce([]);
  render(<ProjectDetailView projectId="p" teamId="engineering" />);
  await screen.findByText('Project not found');
  expect(screen.queryByText('Other project')).toBeNull();
});
