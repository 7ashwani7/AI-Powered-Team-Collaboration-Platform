import { createContext, useContext } from 'react';

export const NotificationContext = createContext({
  notifications: [],
  unreadCount: 0,
  loading: false,
  refreshNotifications: async () => {},
  markAsRead: async () => {},
  markAllAsRead: async () => {},
  runReminderCheck: async () => ({ createdCount: 0 }),
});

export function useNotifications() {
  return useContext(NotificationContext);
}
