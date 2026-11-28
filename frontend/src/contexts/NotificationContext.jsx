import { useCallback, useEffect, useMemo, useState } from 'react';
import { NotificationContext } from '../hooks/useNotifications.js';
import { useAuth } from '../hooks/useAuth.js';
import { useWorkspace } from '../hooks/useWorkspace.js';
import { useSocket } from '../hooks/useSocket.js';
import { useToast } from '../hooks/useToast.js';
import { notificationService } from '../services/notificationService.js';

export function NotificationProvider({ children }) {
  const { isAuthenticated, user } = useAuth();
  const { activeWorkspace } = useWorkspace();
  const { socket } = useSocket();
  const { addToast } = useToast();

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const refreshNotifications = useCallback(async () => {
    if (!isAuthenticated || !user || !activeWorkspace?.id) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    setLoading(true);
    try {
      const res = await notificationService.list({ limit: 30 });
      setNotifications(res.data?.notifications || []);
      setUnreadCount(res.data?.unreadCount || 0);
    } catch {
      // Silently preserve existing state if background notification polling fails
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, user, activeWorkspace?.id]);

  useEffect(() => {
    refreshNotifications();
  }, [refreshNotifications]);

  useEffect(() => {
    if (!socket) return undefined;

    const handleNewNotification = (incoming) => {
      setNotifications((prev) => [incoming, ...prev.filter((item) => item.id !== incoming.id)]);
      if (!incoming.isRead) {
        setUnreadCount((prev) => prev + 1);
      }
      addToast({
        title: incoming.title,
        message: incoming.message,
        variant: 'info',
      });
    };

    socket.on('notification:new', handleNewNotification);
    return () => {
      socket.off('notification:new', handleNewNotification);
    };
  }, [socket, addToast]);

  const markAsRead = useCallback(async (notificationId) => {
    const res = await notificationService.markRead(notificationId);
    const updated = res.data?.notification;
    if (!updated) return;

    setNotifications((prev) => {
      const target = prev.find((n) => n.id === notificationId);
      if (target && !target.isRead) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
      return prev.map((n) => (n.id === notificationId ? updated : n));
    });
  }, []);

  const markAllAsRead = useCallback(async () => {
    await notificationService.markAllRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
  }, []);

  const runReminderCheck = useCallback(async () => {
    const res = await notificationService.checkReminders();
    await refreshNotifications();
    return res.data || { createdCount: 0 };
  }, [refreshNotifications]);

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      loading,
      refreshNotifications,
      markAsRead,
      markAllAsRead,
      runReminderCheck,
    }),
    [
      notifications,
      unreadCount,
      loading,
      refreshNotifications,
      markAsRead,
      markAllAsRead,
      runReminderCheck,
    ]
  );

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}
