import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CommandMenuOverlay } from './CommandMenuOverlay.jsx';

vi.mock('../workspace/WorkspaceContext.jsx', () => ({
  useWorkspace: () => ({
    currentWorkspace: { id: 'ws-1', name: 'Acme Corp' },
  }),
}));

describe('CommandMenuOverlay component', () => {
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
