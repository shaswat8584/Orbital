import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { api } from '../../lib/apiClient.js';
import { CommandMenuOverlay } from './CommandMenuOverlay.jsx';

vi.mock('../../lib/apiClient.js', () => ({ api: { get: vi.fn() } }));

vi.mock('../workspace/WorkspaceContext.jsx', () => ({
  useWorkspace: () => ({
    currentWorkspace: { id: 'ws-1', name: 'Acme Corp' },
  }),
}));

describe('CommandMenuOverlay component', () => {
  it('opens the latest project even if a previous search finishes last', async () => {
    let finish;
    const project = { id: 'p2', name: 'Launch' };
    api.get.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }))
      .mockResolvedValueOnce({ projects: [project] });
    const open = vi.fn();
    render(<CommandMenuOverlay isOpen onClose={vi.fn()} onOpenProject={open} />);
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'old' } });
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));
    fireEvent.change(input, { target: { value: 'launch' } });
    await screen.findByText('Launch');
    await act(async () => finish({ projects: [{ id: 'p1', name: 'Old result' }] }));
    expect(screen.queryByText('Old result')).toBeNull();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(open).toHaveBeenCalledWith(project);
  });

  it('renders search input when open', () => {
    render(<CommandMenuOverlay isOpen={true} onClose={vi.fn()} />);

    expect(
      screen.getByPlaceholderText(/Search issues, projects, or commands/i)
    ).toBeInTheDocument();
  });

  it('triggers onNavigate when clicking a navigation command', () => {
    const handleNavigate = vi.fn();
    const handleClose = vi.fn();
    render(
      <CommandMenuOverlay
        isOpen={true}
        onClose={handleClose}
        onNavigate={handleNavigate}
      />
    );

    const issuesCmd = screen.getByText('Go to All Issues');
    fireEvent.click(issuesCmd);

    expect(handleNavigate).toHaveBeenCalledWith('issues');
    expect(handleClose).toHaveBeenCalled();
  });

  it('calls onClose when pressing Escape key', () => {
    const handleClose = vi.fn();
    render(<CommandMenuOverlay isOpen={true} onClose={handleClose} />);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(handleClose).toHaveBeenCalled();
  });

  it('does not render anything when isOpen is false', () => {
    render(<CommandMenuOverlay isOpen={false} onClose={vi.fn()} />);

    expect(
      screen.queryByPlaceholderText(/Search issues, projects, or commands/i)
    ).not.toBeInTheDocument();
  });
});
