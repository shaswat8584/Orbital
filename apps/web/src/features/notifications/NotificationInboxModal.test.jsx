import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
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

  it('ignores a delayed All response after switching to Unread', async () => {
    let finish;
    const count = vi.fn();
    api.get.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }))
      .mockResolvedValueOnce({ data: [{ id: '1', title: 'New' }], unreadCount: 1 });
    render(<NotificationInboxModal isOpen onUnreadCountChange={count} />);
    fireEvent.click(screen.getByText('Unread'));
    await screen.findByText('New');
    await act(async () => finish({ data: [{ id: '2', title: 'Old', isRead: true }], unreadCount: 0 }));
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(count).toHaveBeenCalledTimes(1);
    expect(count).toHaveBeenCalledWith(1);
  });

  it('removes individually and bulk read items from Unread', async () => {
    api.get.mockResolvedValue([{ id: '1', title: 'First' }, { id: '2', title: 'Second' }]);
    render(<NotificationInboxModal isOpen />);
    fireEvent.click(screen.getByText('Unread'));
    fireEvent.click((await screen.findAllByLabelText('Mark as read'))[0]);
    await waitFor(() => expect(screen.queryByText('First')).toBeNull());
    expect(screen.getByText('Second')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Mark all read'));
    expect(await screen.findByText('All caught up')).toBeInTheDocument();
  });

  it('allows retry when notifications cannot be loaded', async () => {
    api.get.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce([]);
    render(<NotificationInboxModal isOpen />);
    fireEvent.click(await screen.findByText('Retry'));
    expect(await screen.findByText('All caught up')).toBeInTheDocument();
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
