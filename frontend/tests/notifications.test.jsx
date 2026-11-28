import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../src/contexts/ThemeContext.jsx';
import { ToastProvider } from '../src/contexts/ToastContext.jsx';
import { AuthContext } from '../src/hooks/useAuth.js';
import { WorkspaceContext } from '../src/hooks/useWorkspace.js';
import { SocketContext } from '../src/hooks/useSocket.js';
import { NotificationContext } from '../src/hooks/useNotifications.js';
import { NotificationBell } from '../src/components/notifications/NotificationBell.jsx';
import { NotificationsPage } from '../src/pages/notifications/NotificationsPage.jsx';
import { notificationService } from '../src/services/notificationService.js';

describe('Frontend Phase 14 Real-Time Notifications & Preferences UI', () => {
  it('renders unread count in NotificationBell and opens interactive popover', async () => {
    const markAsRead = vi.fn().mockResolvedValue({});
    const markAllAsRead = vi.fn().mockResolvedValue({});

    render(
      <MemoryRouter>
        <SocketContext.Provider value={{ socket: null, connected: true, subscribeProject: vi.fn() }}>
          <NotificationContext.Provider
            value={{
              notifications: [
                {
                  id: 'n1',
                  type: 'task_assigned',
                  title: 'Assigned to PROJ-1',
                  message: 'Alice assigned you to "Ship alerts"',
                  entityType: 'task',
                  entityId: 't1',
                  isRead: false,
                  createdAt: new Date().toISOString(),
                },
              ],
              unreadCount: 1,
              loading: false,
              refreshNotifications: vi.fn(),
              markAsRead,
              markAllAsRead,
              runReminderCheck: vi.fn(),
            }}
          >
            <NotificationBell />
          </NotificationContext.Provider>
        </SocketContext.Provider>
      </MemoryRouter>
    );

    const bellBtn = screen.getByRole('button', { name: /Notifications \(1 unread\)/i });
    fireEvent.click(bellBtn);

    expect(screen.getByText('Assigned to PROJ-1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Mark notification Assigned to PROJ-1 as read/i }));
    await waitFor(() => expect(markAsRead).toHaveBeenCalledWith('n1'));
  });

  it('loads notification history and updates notification preferences on NotificationsPage', async () => {
    const listSpy = vi.spyOn(notificationService, 'list').mockResolvedValue({
      data: {
        notifications: [
          {
            id: 'n10',
            type: 'meeting_invite',
            title: 'Meeting invite: Weekly Sync',
            message: 'Bob invited you',
            entityType: 'meeting',
            entityId: 'm10',
            isRead: false,
            createdAt: new Date().toISOString(),
          },
        ],
        unreadCount: 1,
      },
    });
    const prefsGetSpy = vi.spyOn(notificationService, 'getPreferences').mockResolvedValue({
      data: { preferences: { inApp: true, email: true, taskAssigned: true, mentions: true, deadlines: true, meetings: true, aiRecommendations: true } },
    });
    const prefsPutSpy = vi.spyOn(notificationService, 'updatePreferences').mockResolvedValue({
      data: { preferences: { inApp: true, email: true, taskAssigned: false, mentions: true, deadlines: true, meetings: true, aiRecommendations: true } },
    });

    render(
      <MemoryRouter>
        <ThemeProvider>
          <ToastProvider>
            <AuthContext.Provider
              value={{
                user: { id: 'u1', name: 'Elena', isEmailVerified: true },
                isAuthenticated: true,
                isBootstrapping: false,
              }}
            >
              <WorkspaceContext.Provider
                value={{
                  activeWorkspace: { id: 'w1', name: 'Acme Corp', role: 'owner' },
                  isOwnerOrAdmin: true,
                }}
              >
                <NotificationContext.Provider
                  value={{
                    notifications: [],
                    unreadCount: 1,
                    loading: false,
                    refreshNotifications: vi.fn().mockResolvedValue({}),
                    markAsRead: vi.fn().mockResolvedValue({}),
                    markAllAsRead: vi.fn().mockResolvedValue({}),
                    runReminderCheck: vi.fn().mockResolvedValue({ createdCount: 0 }),
                  }}
                >
                  <NotificationsPage />
                </NotificationContext.Provider>
              </WorkspaceContext.Provider>
            </AuthContext.Provider>
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Meeting invite: Weekly Sync')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Notification Preferences' }));
    await waitFor(() => expect(screen.getByText('Task Assignments & Status Changes')).toBeInTheDocument());

    const taskCheckbox = screen.getByLabelText(/Task Assignments & Status Changes/i);
    fireEvent.click(taskCheckbox);
    fireEvent.click(screen.getByRole('button', { name: /Save Preferences/i }));

    await waitFor(() => {
      expect(prefsPutSpy).toHaveBeenCalledWith(expect.objectContaining({ taskAssigned: false }));
    });

    listSpy.mockRestore();
    prefsGetSpy.mockRestore();
    prefsPutSpy.mockRestore();
  });
});
