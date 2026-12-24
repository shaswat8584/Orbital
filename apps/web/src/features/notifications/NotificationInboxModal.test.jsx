import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { NotificationInboxModal } from './NotificationInboxModal.jsx';
import { api } from '../../lib/apiClient.js';

vi.mock('../../lib/apiClient.js', () => ({
  api: {
    get: vi.fn(),
    patch: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock('../workspace/WorkspaceContext.jsx', () => ({
  useWorkspace: () => ({
    currentWorkspace: { id: 'ws-1', name: 'Core', slug: 'core' },
  }),
}));

describe('NotificationInboxModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches parent issue by identifier with workspaceId for comment.created notifications', async () => {
    const issue = { id: 'iss-1', identifier: 'ENG-1', title: 'Fix login' };
    api.get.mockImplementation((url) => {
      if (url.startsWith('/workspaces/ws-1/notifications')) {
        return Promise.resolve({
          data: [
            {
              id: 'notif-1',
              type: 'comment.created',
              title: 'New comment on ENG-1',
              message: 'Ada commented',
              isRead: true,
              createdAt: new Date().toISOString(),
            },
          ],
          unreadCount: 0,
        });
      }
      if (url === '/issues/ENG-1?workspaceId=ws-1') {
        return Promise.resolve({ issue });
      }
      return Promise.resolve({});
    });

    const onOpenIssue = vi.fn();
    const onClose = vi.fn();

    render(
      <NotificationInboxModal
        isOpen
        onClose={onClose}
        onOpenIssue={onOpenIssue}
      />
    );

    const row = await screen.findByText('New comment on ENG-1');
    fireEvent.click(row);

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/issues/ENG-1?workspaceId=ws-1');
      expect(onOpenIssue).toHaveBeenCalledWith(issue);
      expect(onClose).toHaveBeenCalled();
    });
  });
});
