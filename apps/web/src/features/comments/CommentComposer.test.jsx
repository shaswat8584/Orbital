import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CommentComposer } from './CommentComposer.jsx';
import { api } from '../../lib/apiClient.js';

vi.mock('../../lib/apiClient.js', () => ({
  api: {
    post: vi.fn(),
  },
}));

vi.mock('../auth/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: { id: 'u-1', name: 'Alex Developer', email: 'alex@example.com' },
  }),
}));

describe('CommentComposer component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders textarea with user initials and disabled comment button initially', () => {
    render(<CommentComposer issueId="issue-123" />);

    expect(screen.getByText('AD')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Leave a comment/i)).toBeInTheDocument();
    const submitBtn = screen.getByRole('button', { name: /Comment/i });
    expect(submitBtn).toBeDisabled();
  });

  it('submits a comment when clicking Comment button', async () => {
    const handleCommentAdded = vi.fn();
    api.post.mockResolvedValueOnce({
      comment: { id: 'c-1', body: 'Great work on this!' },
    });

    render(
      <CommentComposer
        issueId="issue-123"
        onCommentAdded={handleCommentAdded}
      />
    );

    const textarea = screen.getByPlaceholderText(/Leave a comment/i);
    fireEvent.change(textarea, { target: { value: 'Great work on this!' } });

    const submitBtn = screen.getByRole('button', { name: /Comment/i });
    expect(submitBtn).not.toBeDisabled();
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/issues/issue-123/comments', {
        body: 'Great work on this!',
      });
      expect(handleCommentAdded).toHaveBeenCalledWith({
        id: 'c-1',
        body: 'Great work on this!',
      });
      expect(textarea.value).toBe('');
    });
  });

  it('submits comment on Ctrl+Enter', async () => {
    api.post.mockResolvedValueOnce({
      comment: { id: 'c-2', body: 'Keyboard submitted comment' },
    });

    render(<CommentComposer issueId="issue-123" />);

    const textarea = screen.getByPlaceholderText(/Leave a comment/i);
    fireEvent.change(textarea, { target: { value: 'Keyboard submitted comment' } });

    fireEvent.keyDown(textarea, { key: 'Enter', ctrlKey: true });

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/issues/issue-123/comments', {
        body: 'Keyboard submitted comment',
      });
    });
  });
});
