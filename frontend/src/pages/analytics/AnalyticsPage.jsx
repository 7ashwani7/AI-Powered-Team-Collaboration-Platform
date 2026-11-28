import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  FolderKanban,
  RefreshCw,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Select,
  Skeleton,
} from '../../components/ui/index.js';
import { useToast } from '../../hooks/useToast.js';
import { analyticsService } from '../../services/analyticsService.js';
import { projectService } from '../../services/projectService.js';
import { teamService } from '../../services/teamService.js';

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--bg-elevated)',
  borderColor: 'var(--border-default)',
  color: 'var(--text-primary)',
  borderRadius: '6px',
  fontSize: '12px',
};

const STATUS_BADGE = {
  planning: 'neutral',
  active: 'info',
  at_risk: 'warning',
  on_hold: 'neutral',
  completed: 'success',
};

export function AnalyticsPage() {
  const { addToast } = useToast();

  const [days, setDays] = useState('30');
  const [projectId, setProjectId] = useState('');
  const [teamId, setTeamId] = useState('');

  const [analytics, setAnalytics] = useState(null);
  const [projects, setProjects] = useState([]);
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState('');

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [anaRes, projRes, teamRes] = await Promise.all([
        analyticsService.getAnalytics({
          days: Number(days),
          projectId: projectId || undefined,
          teamId: teamId || undefined,
        }),
        projectService.listProjects({ page: 1, limit: 100 }),
        teamService.listTeams({ page: 1, limit: 100 }),
      ]);
      setAnalytics(anaRes.data?.analytics || null);
      setProjects(projRes.data?.projects || []);
      setTeams(teamRes.data?.teams || []);
    } catch (err) {
      setError(err.message || 'Unable to compute workspace analytics');
    } finally {
      setLoading(false);
    }
  }, [days, projectId, teamId]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const handleExport = async (format) => {
    setExporting(format);
    try {
      const blob = await analyticsService.downloadExport({
        days: Number(days),
        projectId: projectId || undefined,
        teamId: teamId || undefined,
        format,
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `workspace-analytics-${new Date().toISOString().slice(0, 10)}.${format}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      addToast({ title: `Exported ${format.toUpperCase()} report`, variant: 'success' });
    } catch (err) {
      addToast({ title: 'Export failed', message: err.message, variant: 'error' });
    } finally {
      setExporting('');
    }
  };

  const summary = analytics?.summary || {};
  const trendData = (analytics?.trends || []).map((row) => ({
    ...row,
    shortDate: row.date.slice(5),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-textPrimary">Analytics &amp; Reporting</h1>
          <p className="text-sm text-textSecondary mt-0.5">
            Live project progress, task completion trends, contributor workload, and deadline metrics
            calculated strictly from persisted workspace records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" leftIcon={RefreshCw} onClick={loadAnalytics}>
            Refresh
          </Button>
          <Button
            variant="outline"
            leftIcon={Download}
            loading={exporting === 'csv'}
            onClick={() => handleExport('csv')}
          >
            Export CSV
          </Button>
          <Button
            variant="primary"
            leftIcon={Download}
            loading={exporting === 'json'}
            onClick={() => handleExport('json')}
          >
            Export JSON
          </Button>
        </div>
      </div>

      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Select
            label="Time Window"
            value={days}
            onChange={(e) => setDays(e.target.value)}
            options={[
              { value: '7', label: 'Last 7 Days' },
              { value: '30', label: 'Last 30 Days' },
              { value: '90', label: 'Last 90 Days' },
            ]}
          />
          <Select
            label="Project Filter"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            options={[
              { value: '', label: 'All Accessible Projects' },
              ...projects.map((p) => ({ value: p.id, label: `${p.key} · ${p.name}` })),
            ]}
          />
          <Select
            label="Team Filter"
            value={teamId}
            onChange={(e) => setTeamId(e.target.value)}
            options={[
              { value: '', label: 'All Teams' },
              ...teams.map((t) => ({ value: t.id, label: `${t.code} · ${t.name}` })),
            ]}
          />
        </div>
      </Card>

      {error ? <ErrorBanner message={error} onRetry={loadAnalytics} /> : null}

      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
          <Skeleton className="h-72 w-full" />
        </div>
      ) : !analytics ? (
        <EmptyState
          icon={BarChart3}
          title="No analytics data available"
          description="Create projects and track tasks in your workspace to compute delivery metrics."
        />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <Card>
              <div className="flex items-center justify-between text-xs text-textMuted">
                <span>Accessible Projects</span>
                <FolderKanban className="h-4 w-4" />
              </div>
              <p className="text-2xl font-semibold text-textPrimary tabular-nums mt-2">
                {summary.totalProjects ?? 0}
              </p>
              <p className="text-xs text-textSecondary mt-1">
                {summary.atRiskProjects ?? 0} at risk · {summary.completedProjects ?? 0} completed
              </p>
            </Card>

            <Card>
              <div className="flex items-center justify-between text-xs text-textMuted">
                <span>Task Completion</span>
                <CheckCircle2 className="h-4 w-4 text-[var(--status-success-text)]" />
              </div>
              <p className="text-2xl font-semibold text-textPrimary tabular-nums mt-2">
                {summary.completionRatePercent ?? 0}%
              </p>
              <p className="text-xs text-textSecondary mt-1 tabular-nums">
                {summary.completedTasks ?? 0} of {summary.totalTasks ?? 0} tasks done
              </p>
            </Card>

            <Card>
              <div className="flex items-center justify-between text-xs text-textMuted">
                <span>Overdue Tasks</span>
                <Clock className="h-4 w-4 text-[var(--status-danger-text)]" />
              </div>
              <p className="text-2xl font-semibold text-textPrimary tabular-nums mt-2">
                {summary.overdueTasks ?? 0}
              </p>
              <p className="text-xs text-textSecondary mt-1">Past scheduled due date</p>
            </Card>

            <Card>
              <div className="flex items-center justify-between text-xs text-textMuted">
                <span>Blocked Tasks</span>
                <AlertTriangle className="h-4 w-4 text-[var(--status-warning-text)]" />
              </div>
              <p className="text-2xl font-semibold text-textPrimary tabular-nums mt-2">
                {summary.blockedTasks ?? 0}
              </p>
              <p className="text-xs text-textSecondary mt-1">Waiting on dependencies/input</p>
            </Card>

            <Card>
              <div className="flex items-center justify-between text-xs text-textMuted">
                <span>On-Time Rate</span>
                <BarChart3 className="h-4 w-4 text-accent-text" />
              </div>
              <p className="text-2xl font-semibold text-textPrimary tabular-nums mt-2">
                {summary.onTimeRatePercent === null || summary.onTimeRatePercent === undefined
                  ? 'N/A'
                  : `${summary.onTimeRatePercent}%`}
              </p>
              <p className="text-xs text-textSecondary mt-1">Dated completed deliverables</p>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card title="Task Completion Trend" subtitle={`Daily created vs completed (${days}d)`}>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" />
                    <XAxis dataKey="shortDate" stroke="var(--text-muted)" fontSize={11} />
                    <YAxis allowDecimals={false} stroke="var(--text-muted)" fontSize={11} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="createdTasks"
                      name="Created"
                      stroke="var(--chart-primary)"
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="completedTasks"
                      name="Completed"
                      stroke="var(--chart-success)"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title="Work Distribution by Status" subtitle="Active & archived task counts">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.taskByStatus || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" />
                    <XAxis dataKey="label" stroke="var(--text-muted)" fontSize={11} />
                    <YAxis allowDecimals={false} stroke="var(--text-muted)" fontSize={11} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="count" name="Tasks" fill="var(--chart-primary)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title="Deadline Performance" subtitle="Completion punctuality & open schedule">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.deadlinePerformance || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" />
                    <XAxis dataKey="label" stroke="var(--text-muted)" fontSize={11} />
                    <YAxis allowDecimals={false} stroke="var(--text-muted)" fontSize={11} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="count" name="Tasks" fill="var(--chart-secondary)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title="Contributor Workload" subtitle="Open vs completed tasks per member">
              {analytics.memberWorkload?.length ? (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.memberWorkload}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" />
                      <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={11} />
                      <YAxis allowDecimals={false} stroke="var(--text-muted)" fontSize={11} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Legend />
                      <Bar dataKey="openTasks" name="Open" fill="var(--chart-primary)" radius={[4, 4, 0, 0]} />
                      <Bar
                        dataKey="overdueTasks"
                        name="Overdue"
                        fill="var(--chart-danger)"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="completedTasks"
                        name="Completed"
                        fill="var(--chart-success)"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState
                  title="No assigned tasks yet"
                  description="Assign tasks to team members to inspect workload distribution."
                />
              )}
            </Card>
          </div>

          <Card title="Workspace Activity & Code Velocity" subtitle={`Daily events (${days}d)`}>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" />
                  <XAxis dataKey="shortDate" stroke="var(--text-muted)" fontSize={11} />
                  <YAxis allowDecimals={false} stroke="var(--text-muted)" fontSize={11} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="workspaceEvents"
                    name="Workspace Activity"
                    stroke="var(--chart-secondary)"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="codeEvents"
                    name="GitHub Commits & PRs"
                    stroke="var(--chart-warning)"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card title="Project Progress & Health Matrix" padding="p-0" className="overflow-hidden">
            {analytics.projectProgress?.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No accessible projects matched current filters"
                  description="Clear filters or create a project to inspect per-project progress."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-borderDefault bg-subtle/60 text-xs uppercase text-textMuted">
                      <th className="py-3 px-4 font-semibold">Project</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold">Tasks</th>
                      <th className="py-3 px-4 font-semibold">Overdue</th>
                      <th className="py-3 px-4 font-semibold">Blocked</th>
                      <th className="py-3 px-4 font-semibold">Completion</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-borderDefault">
                    {analytics.projectProgress.map((p) => (
                      <tr key={p.id} className="hover:bg-subtle/40">
                        <td className="py-3 px-4 font-medium text-textPrimary">
                          <Link to={`/projects/${p.id}`} className="hover:underline">
                            <span className="font-mono text-xs text-textMuted mr-2">{p.key}</span>
                            {p.name}
                          </Link>
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant={STATUS_BADGE[p.status] || 'neutral'}>
                            {p.status.replace('_', ' ')}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 tabular-nums text-textSecondary">
                          {p.completedTasks} / {p.totalTasks}
                        </td>
                        <td className="py-3 px-4 tabular-nums text-textSecondary">
                          {p.overdueTasks}
                        </td>
                        <td className="py-3 px-4 tabular-nums text-textSecondary">
                          {p.blockedTasks}
                        </td>
                        <td className="py-3 px-4 w-48">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 rounded bg-borderDefault overflow-hidden">
                              <div
                                className="h-full bg-[var(--accent-primary)]"
                                style={{ width: `${p.progressPercent}%` }}
                              />
                            </div>
                            <span className="text-xs font-semibold tabular-nums text-textPrimary w-10 text-right">
                              {p.progressPercent}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
