import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BellOff, Check, CheckCheck, Clock, ExternalLink, Save } from 'lucide-react';
import { Badge, Button, Card, EmptyState, ErrorBanner, Skeleton } from '../../components/ui/index.js';
import { useNotifications } from '../../hooks/useNotifications.js';
import { useToast } from '../../hooks/useToast.js';
import { notificationService } from '../../services/notificationService.js';
import { resolveNotificationLink } from '../../utils/notificationLinks.js';

const DEFAULT_PREFERENCES = {
  inApp: true,
  email: true,
  taskAssigned: true,
  mentions: true,
  deadlines: true,
  meetings: true,
  aiRecommendations: true,
};

const PREFERENCE_ITEMS = [
  {
    key: 'inApp',
    label: 'In-App Notifications',
    description: 'Deliver real-time alerts inside the workspace notification drawer and feed.',
  },
  {
    key: 'email',
    label: 'Email Delivery',
    description: 'Send email notices for invitations, password security, and critical updates.',
  },
  {
    key: 'taskAssigned',
    label: 'Task Assignments & Status Changes',
    description: 'Notify when you are assigned to a task or when its workflow status changes.',
  },
  {
    key: 'mentions',
    label: 'Comment Mentions',
    description: 'Notify when teammates mention you in task discussions.',
  },
  {
    key: 'deadlines',
    label: 'Upcoming Deadline Reminders',
    description: 'Alert when tasks assigned to you are due within 24 hours.',
  },
  {
    key: 'meetings',
    label: 'Meeting Invites & Start Reminders',
    description: 'Notify on new calendar invites and meetings starting within 60 minutes.',
  },
  {
    key: 'aiRecommendations',
    label: 'AI Intelligence Alerts',
    description: 'Notify when AI surfaces new risk analyses or action recommendations.',
  },
];

function formatNotificationType(type) {
  return String(type || 'update')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function NotificationsPage() {
  const { unreadCount, refreshNotifications, markAsRead, markAllAsRead, runReminderCheck } =
    useNotifications();
  const { addToast } = useToast();

  const [activeTab, setActiveTab] = useState('history');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [items, setItems] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState('');

  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const [loadingPrefs, setLoadingPrefs] = useState(true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [checkingReminders, setCheckingReminders] = useState(false);

  const loadHistory = useCallback(async () => {
    setLoadingList(true);
    setListError('');
    try {
      const res = await notificationService.list({ unreadOnly, limit: 50 });
      setItems(res.data?.notifications || []);
    } catch (err) {
      setListError(err.message || 'Unable to load notifications');
    } finally {
      setLoadingList(false);
    }
  }, [unreadOnly]);

  const loadPreferences = useCallback(async () => {
    setLoadingPrefs(true);
    try {
      const res = await notificationService.getPreferences();
      setPreferences({ ...DEFAULT_PREFERENCES, ...(res.data?.preferences || {}) });
    } catch (err) {
      addToast({ title: 'Unable to load preferences', message: err.message, variant: 'error' });
    } finally {
      setLoadingPrefs(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    loadPreferences();
  }, [loadPreferences]);

  const handleMarkOneRead = async (id) => {
    await markAsRead(id);
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
  };

  const handleMarkAllRead = async () => {
    await markAllAsRead();
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const handleCheckReminders = async () => {
    setCheckingReminders(true);
    try {
      const result = await runReminderCheck();
      await loadHistory();
      addToast({
        title: 'Reminder check finished',
        message:
          result.createdCount > 0
            ? `Generated ${result.createdCount} upcoming deadline or meeting reminder(s).`
            : 'No new upcoming deadlines or starting meetings found.',
        variant: 'info',
      });
    } catch (err) {
      addToast({ title: 'Reminder check failed', message: err.message, variant: 'error' });
    } finally {
      setCheckingReminders(false);
    }
  };

  const handleSavePreferences = async (e) => {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      const res = await notificationService.updatePreferences(preferences);
      setPreferences({ ...DEFAULT_PREFERENCES, ...(res.data?.preferences || {}) });
      await refreshNotifications();
      addToast({
        title: 'Preferences saved',
        message: 'Your notification delivery preferences have been updated.',
        variant: 'success',
      });
    } catch (err) {
      addToast({ title: 'Unable to save preferences', message: err.message, variant: 'error' });
    } finally {
      setSavingPrefs(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-textPrimary">Notifications &amp; Alerts</h1>
          <p className="text-sm text-textSecondary mt-0.5">
            Track real-time task assignments, comment mentions, deadlines, meetings, and alert rules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            leftIcon={Clock}
            loading={checkingReminders}
            onClick={handleCheckReminders}
          >
            Check Deadlines &amp; Meetings
          </Button>
          {unreadCount > 0 ? (
            <Button variant="primary" leftIcon={CheckCheck} onClick={handleMarkAllRead}>
              Mark All Read ({unreadCount})
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-2 border-b border-borderDefault pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={[
            'px-3 py-1.5 text-sm font-medium rounded-md border transition-colors',
            activeTab === 'history'
              ? 'bg-accent-soft text-accent-text border-[var(--accent-primary)]/40'
              : 'bg-surface text-textSecondary border-transparent hover:bg-subtle hover:text-textPrimary',
          ].join(' ')}
        >
          Notification History ({unreadCount} unread)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('preferences')}
          className={[
            'px-3 py-1.5 text-sm font-medium rounded-md border transition-colors',
            activeTab === 'preferences'
              ? 'bg-accent-soft text-accent-text border-[var(--accent-primary)]/40'
              : 'bg-surface text-textSecondary border-transparent hover:bg-subtle hover:text-textPrimary',
          ].join(' ')}
        >
          Notification Preferences
        </button>
      </div>

      {activeTab === 'history' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button
                variant={!unreadOnly ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setUnreadOnly(false)}
              >
                All Alerts
              </Button>
              <Button
                variant={unreadOnly ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setUnreadOnly(true)}
              >
                Unread Only
              </Button>
            </div>
          </div>

          {listError ? <ErrorBanner message={listError} onRetry={loadHistory} /> : null}

          {loadingList ? (
            <div className="space-y-3">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              icon={unreadOnly ? BellOff : Bell}
              title={unreadOnly ? 'No unread notifications' : 'No notifications recorded'}
              description={
                unreadOnly
                  ? 'You have caught up on all alerts in this workspace.'
                  : 'Task assignments, mentions, invitations, and reminders will appear here.'
              }
            />
          ) : (
            <Card padding="p-0" className="divide-y divide-borderDefault overflow-hidden">
              {items.map((notif) => (
                <div
                  key={notif.id}
                  className={[
                    'p-4 flex flex-wrap items-start justify-between gap-4',
                    notif.isRead ? 'bg-surface' : 'bg-accent-soft/30',
                  ].join(' ')}
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={notif.isRead ? 'neutral' : 'info'}>
                        {formatNotificationType(notif.type)}
                      </Badge>
                      <span className="text-sm font-semibold text-textPrimary">{notif.title}</span>
                    </div>
                    <p className="text-sm text-textSecondary">{notif.message}</p>
                    <p className="text-xs text-textMuted">
                      {new Date(notif.createdAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      to={resolveNotificationLink(notif)}
                      onClick={() => {
                        if (!notif.isRead) handleMarkOneRead(notif.id);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-md border border-borderDefault bg-surface text-xs font-medium text-textPrimary hover:bg-subtle"
                    >
                      Open
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                    {!notif.isRead ? (
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={Check}
                        onClick={() => handleMarkOneRead(notif.id)}
                      >
                        Mark Read
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </Card>
          )}
        </div>
      ) : (
        <Card>
          <form onSubmit={handleSavePreferences} className="space-y-5">
            <div>
              <h2 className="text-base font-semibold text-textPrimary">Delivery Preferences</h2>
              <p className="text-xs text-textSecondary mt-0.5">
                Configure which workspace events trigger real-time alerts and reminders for your
                account.
              </p>
            </div>

            {loadingPrefs ? (
              <div className="space-y-3">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : (
              <div className="divide-y divide-borderDefault border border-borderDefault rounded-md">
                {PREFERENCE_ITEMS.map((pref) => (
                  <label
                    key={pref.key}
                    className="flex items-start justify-between gap-4 p-4 cursor-pointer hover:bg-subtle/50"
                  >
                    <div>
                      <p className="text-sm font-medium text-textPrimary">{pref.label}</p>
                      <p className="text-xs text-textSecondary mt-0.5">{pref.description}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(preferences[pref.key])}
                      onChange={(e) =>
                        setPreferences((prev) => ({ ...prev, [pref.key]: e.target.checked }))
                      }
                      className="mt-0.5 h-4 w-4 rounded border-borderDefault accent-[var(--accent-primary)]"
                    />
                  </label>
                ))}
              </div>
            )}

            <div className="flex justify-end">
              <Button type="submit" variant="primary" leftIcon={Save} loading={savingPrefs}>
                Save Preferences
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
