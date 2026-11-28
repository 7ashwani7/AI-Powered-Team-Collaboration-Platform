import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  BrainCircuit,
  CalendarClock,
  CheckSquare,
  FolderKanban,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, EmptyState, ErrorBanner, Skeleton } from '../../components/ui/index.js';
import { useWorkspace } from '../../hooks/useWorkspace.js';
import { dashboardService } from '../../services/dashboardService.js';

const STATUS_BADGE_MAP = {
  planning: 'neutral',
  active: 'info',
  at_risk: 'warning',
  on_hold: 'neutral',
  completed: 'success',
  healthy: 'success',
  critical: 'danger',
  informational: 'info',
  todo: 'neutral',
  in_progress: 'info',
  in_review: 'info',
  blocked: 'danger',
  done: 'success',
};

export function DashboardPage() {
  const { activeWorkspace } = useWorkspace();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async (signal) => {
    if (!activeWorkspace) return;
    setLoading(true);
    setError('');
    try {
      const res = await dashboardService.getWorkspaceDashboard(signal);
      setData(res.data);
    } catch (err) {
      if (err.name === 'AbortError') return;
      setError(err.message || 'Unable to load workspace dashboard.');
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace]);

  useEffect(() => {
    const controller = new AbortController();
    loadDashboard(controller.signal);
    return () => controller.abort();
  }, [loadDashboard]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-64" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  if (error) {
    return <ErrorBanner title="Dashboard unavailable" message={error} onRetry={() => loadDashboard()} />;
  }

  const overview = data?.overview || {};
  const recentProjects = data?.recentProjects || [];
  const myTasks = data?.myTasks || [];
  const upcomingDeadlines = data?.upcomingDeadlines || [];
  const recentActivity = data?.recentActivity || [];
  const notifications = data?.notifications || { unreadCount: 0, recent: [] };
  const health = data?.projectHealthSummary || { statusBreakdown: {}, overdueTasksCount: 0, blockedTasksCount: 0 };
  const aiInsights = data?.aiInsights || [];

  const kpis = [
    { label: 'Active Teams', value: overview.teamsCount ?? 0, icon: Users, to: '/teams' },
    { label: 'Authorized Projects', value: overview.projectsCount ?? 0, icon: FolderKanban, to: '/projects' },
    { label: 'My Open Tasks', value: overview.myOpenTasksCount ?? 0, icon: CheckSquare },
    {
      label: 'Overdue / Blocked',
      value: (overview.overdueTasksCount ?? 0) + (overview.blockedTasksCount ?? 0),
      icon: AlertTriangle,
      tone: (overview.overdueTasksCount ?? 0) + (overview.blockedTasksCount ?? 0) > 0 ? 'danger' : 'neutral',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-textPrimary">Workspace Dashboard</h2>
          <p className="text-sm text-textSecondary mt-1">
            Live overview of projects, assigned tasks, deadlines, activity, and AI health across{' '}
            <span className="font-medium text-textPrimary">{activeWorkspace?.name}</span>.
          </p>
        </div>

        <Button
          variant="outline"
          leftIcon={RefreshCw}
          loading={loading}
          onClick={() => loadDashboard()}
        >
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          const cardBody = (
            <Card className="h-full">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-textMuted uppercase tracking-wide">
                  {kpi.label}
                </p>
                <Icon
                  className={[
                    'h-4 w-4',
                    kpi.tone === 'danger' ? 'text-[var(--status-danger-text)]' : 'text-textMuted',
                  ].join(' ')}
                  aria-hidden="true"
                />
              </div>
              <p className="text-2xl font-semibold text-textPrimary mt-2 tabular-nums">
                {kpi.value}
              </p>
            </Card>
          );
          return kpi.to ? (
            <Link key={kpi.label} to={kpi.to} className="block hover:opacity-95">
              {cardBody}
            </Link>
          ) : (
            <div key={kpi.label}>{cardBody}</div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="Recent Projects" subtitle="Calculated progress from tracked project tasks">
          {recentProjects.length === 0 ? (
            <EmptyState
              icon={FolderKanban}
              title="No projects in this workspace yet"
              description="Projects created by you or assigned to your teams appear here."
            />
          ) : (
            <div className="space-y-3">
              {recentProjects.map((project) => (
                <Link
                  key={project.id}
                  to={`/projects/${project.id}`}
                  className="block p-3 rounded-md border border-borderDefault bg-subtle/50 space-y-2 hover:border-[var(--accent-primary)] transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-xs font-mono text-textMuted mr-2">{project.key}</span>
                      <span className="text-sm font-semibold text-textPrimary">{project.name}</span>
                    </div>
                    <Badge variant={STATUS_BADGE_MAP[project.status] || 'neutral'}>
                      {project.status}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between text-xs text-textMuted tabular-nums">
                    <span>
                      {project.completedTasks}/{project.totalTasks} tasks complete
                    </span>
                    <span>{project.progressPercent}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded bg-borderDefault overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent-primary)]"
                      style={{ width: `${project.progressPercent}%` }}
                    />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card title="My Open Tasks" subtitle="Tasks assigned directly to you">
          {myTasks.length === 0 ? (
            <EmptyState
              icon={CheckSquare}
              title="No open tasks assigned to you"
              description="Assigned project tasks and deadlines will appear here automatically."
            />
          ) : (
            <div className="divide-y divide-borderDefault">
              {myTasks.map((task) => (
                <div key={task.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-textMuted">{task.taskKey}</span>
                      <p className="text-sm font-medium text-textPrimary truncate">{task.title}</p>
                    </div>
                    <p className="text-xs text-textMuted mt-0.5">
                      {task.projectName}
                      {task.dueDate
                        ? ` · Due ${new Date(task.dueDate).toLocaleDateString()}`
                        : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {task.isOverdue ? <Badge variant="danger">Overdue</Badge> : null}
                    <Badge variant={STATUS_BADGE_MAP[task.status] || 'neutral'}>{task.status}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Upcoming Deadlines" subtitle="Due within 14 days or overdue">
          {upcomingDeadlines.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="No upcoming deadlines"
              description="Open tasks with target due dates within the next 14 days appear here."
            />
          ) : (
            <div className="divide-y divide-borderDefault">
              {upcomingDeadlines.map((item) => (
                <div key={item.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-textPrimary truncate">
                      <span className="font-mono text-xs text-textMuted mr-2">{item.taskKey}</span>
                      {item.title}
                    </p>
                    <p className="text-xs text-textMuted">{item.projectName}</p>
                  </div>
                  <Badge variant={item.isOverdue ? 'danger' : 'warning'}>
                    {new Date(item.dueDate).toLocaleDateString()}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Project Health Summary" subtitle="Computed strictly from live project & task state">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              { label: 'Active', val: health.statusBreakdown?.active ?? 0, variant: 'info' },
              { label: 'At Risk', val: health.statusBreakdown?.at_risk ?? 0, variant: 'warning' },
              { label: 'Completed', val: health.statusBreakdown?.completed ?? 0, variant: 'success' },
              { label: 'Planning', val: health.statusBreakdown?.planning ?? 0, variant: 'neutral' },
              { label: 'Overdue Tasks', val: health.overdueTasksCount ?? 0, variant: 'danger' },
              { label: 'Blocked Tasks', val: health.blockedTasksCount ?? 0, variant: 'danger' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="p-3 rounded-md border border-borderDefault bg-subtle/40"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs text-textMuted">{stat.label}</span>
                  <Badge variant={stat.variant}>{stat.val}</Badge>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card
          title="AI-Generated Insights"
          subtitle={`Pending approvals: ${overview.pendingRecommendationsCount ?? 0}`}
        >
          {aiInsights.length === 0 ? (
            <EmptyState
              icon={BrainCircuit}
              title="No AI insights generated yet"
              description="AI health assessments, blocker scans, and risk summaries will appear here once analyzed."
            />
          ) : (
            <div className="space-y-3">
              {aiInsights.map((insight) => (
                <div
                  key={insight.id}
                  className="p-3 rounded-md border border-borderDefault bg-subtle/40 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-textMuted">
                      {insight.insightType.replace(/_/g, ' ')}
                    </span>
                    <Badge variant={STATUS_BADGE_MAP[insight.healthStatus] || 'info'}>
                      {insight.healthStatus}
                    </Badge>
                  </div>
                  <p className="text-sm text-textPrimary">{insight.summary}</p>
                  <p className="text-[11px] text-textMuted">
                    {new Date(insight.createdAt).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>

        <div className="space-y-6">
          <Card
            title="Notifications"
            subtitle={`Unread: ${notifications.unreadCount}`}
            actions={
              notifications.unreadCount > 0 ? (
                <Badge variant="info">{notifications.unreadCount} unread</Badge>
              ) : null
            }
          >
            {notifications.recent.length === 0 ? (
              <EmptyState
                icon={Bell}
                title="You are all caught up"
                description="Task assignments, mentions, meeting reminders, and workspace invites appear here."
              />
            ) : (
              <div className="divide-y divide-borderDefault">
                {notifications.recent.map((n) => (
                  <div key={n.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-textPrimary">{n.title}</p>
                      <p className="text-xs text-textSecondary mt-0.5">{n.message}</p>
                    </div>
                    {!n.isRead ? <Badge variant="info">New</Badge> : null}
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Recent Workspace Activity">
            {recentActivity.length === 0 ? (
              <EmptyState
                icon={ShieldAlert}
                title="No recent workspace activity"
                description="Actions across teams, projects, tasks, meetings, and documents appear chronologically."
              />
            ) : (
              <ul className="space-y-2.5">
                {recentActivity.slice(0, 8).map((item) => (
                  <li key={item.id} className="flex items-start gap-2.5 text-xs">
                    <Activity className="h-3.5 w-3.5 text-textMuted mt-0.5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-textPrimary">{item.summary}</p>
                      <p className="text-textMuted mt-0.5">
                        {new Date(item.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
