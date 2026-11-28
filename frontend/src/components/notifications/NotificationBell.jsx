import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Check, CheckCheck, ExternalLink } from 'lucide-react';
import { useNotifications } from '../../hooks/useNotifications.js';
import { useSocket } from '../../hooks/useSocket.js';
import { resolveNotificationLink } from '../../utils/notificationLinks.js';

export function NotificationBell() {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const { connected } = useSocket();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const recentNotifications = notifications.slice(0, 8);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        aria-expanded={open}
        className="relative inline-flex items-center justify-center h-9 px-2.5 gap-1.5 rounded-md border border-borderDefault bg-surface text-textSecondary hover:text-textPrimary hover:bg-subtle transition-colors"
      >
        <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[11px] font-semibold rounded bg-[var(--accent-primary)] text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
        {connected ? (
          <span
            title="Real-time updates connected"
            className="h-2 w-2 rounded-sm bg-[var(--status-success-text)]"
            aria-hidden="true"
          />
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Recent notifications"
          className="absolute right-0 mt-2 w-80 sm:w-96 rounded-md border border-borderDefault bg-elevated shadow-lg z-40 overflow-hidden"
        >
          <div className="px-3.5 py-2.5 border-b border-borderDefault flex items-center justify-between bg-subtle">
            <div>
              <p className="text-xs font-semibold text-textPrimary uppercase tracking-wider">
                Notifications
              </p>
              <p className="text-[11px] text-textMuted">
                {unreadCount} unread alert{unreadCount === 1 ? '' : 's'}
              </p>
            </div>
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={markAllAsRead}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border border-borderDefault bg-surface text-textSecondary hover:text-textPrimary hover:bg-subtle"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            ) : null}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-borderDefault">
            {recentNotifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-textMuted">
                No notifications in this workspace yet.
              </div>
            ) : (
              recentNotifications.map((notif) => (
                <div
                  key={notif.id}
                  className={[
                    'px-3.5 py-3 flex items-start justify-between gap-2.5 text-xs',
                    notif.isRead ? 'bg-surface' : 'bg-accent-soft/40',
                  ].join(' ')}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5">
                      {!notif.isRead ? (
                        <span className="h-1.5 w-1.5 rounded-sm bg-[var(--accent-primary)] shrink-0" />
                      ) : null}
                      <Link
                        to={resolveNotificationLink(notif)}
                        onClick={() => {
                          if (!notif.isRead) markAsRead(notif.id);
                          setOpen(false);
                        }}
                        className="font-semibold text-textPrimary hover:underline truncate"
                      >
                        {notif.title}
                      </Link>
                    </div>
                    <p className="text-textSecondary line-clamp-2">{notif.message}</p>
                    <p className="text-[11px] text-textMuted">
                      {new Date(notif.createdAt).toLocaleString()}
                    </p>
                  </div>
                  {!notif.isRead ? (
                    <button
                      type="button"
                      onClick={() => markAsRead(notif.id)}
                      aria-label={`Mark notification ${notif.title} as read`}
                      className="p-1 rounded border border-borderDefault text-textMuted hover:text-textPrimary hover:bg-subtle shrink-0"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              ))
            )}
          </div>

          <div className="px-3.5 py-2 border-t border-borderDefault bg-subtle flex items-center justify-between">
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-text hover:underline"
            >
              View all &amp; notification preferences
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
