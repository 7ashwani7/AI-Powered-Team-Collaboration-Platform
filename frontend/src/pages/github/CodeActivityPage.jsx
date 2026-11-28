import { useCallback, useEffect, useState } from 'react';
import {
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Link2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Modal,
  Select,
  Skeleton,
} from '../../components/ui/index.js';
import { useToast } from '../../hooks/useToast.js';
import { useWorkspace } from '../../hooks/useWorkspace.js';
import { githubService } from '../../services/githubService.js';
import { projectService } from '../../services/projectService.js';
import { taskService } from '../../services/taskService.js';

const TYPE_ICONS = {
  commit: GitCommitHorizontal,
  pull_request: GitPullRequest,
  branch: GitBranch,
};

export function CodeActivityPage() {
  const { activeWorkspace, isOwnerOrAdmin } = useWorkspace();
  const { addToast } = useToast();

  const [status, setStatus] = useState(null);
  const [activities, setActivities] = useState([]);
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [activityType, setActivityType] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [linkRepoOpen, setLinkRepoOpen] = useState(false);
  const [availableRepos, setAvailableRepos] = useState([]);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [selectedRepoName, setSelectedRepoName] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [linkingRepo, setLinkingRepo] = useState(false);
  const [syncingRepo, setSyncingRepo] = useState('');

  const [linkTaskActivity, setLinkTaskActivity] = useState(null);
  const [selectedTaskId, setSelectedTaskId] = useState('');

  const loadCodeData = useCallback(async () => {
    if (!activeWorkspace) return;
    setLoading(true);
    setError('');
    try {
      const [statusRes, actRes, projRes, taskRes] = await Promise.all([
        githubService.getStatus(),
        githubService.listActivities({
          activityType,
          projectId: projectFilter,
          limit: 50,
        }),
        projectService.listProjects({ page: 1, limit: 100 }),
        taskService.listTasks({ limit: 100 }),
      ]);
      setStatus(statusRes.data);
      setActivities(actRes.data?.activities || []);
      setProjects(projRes.data?.projects || []);
      setTasks(taskRes.data?.tasks || []);
      setSelectedProjectId(projRes.data?.projects?.[0]?.id || '');
    } catch (err) {
      setError(err.message || 'Unable to load GitHub code activity.');
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace, activityType, projectFilter]);

  useEffect(() => {
    loadCodeData();
  }, [loadCodeData]);

  const handleConnectGitHub = async () => {
    try {
      const res = await githubService.initiateConnect();
      if (res.data?.authorizeUrl) {
        window.location.href = res.data.authorizeUrl;
      }
    } catch (err) {
      addToast({ title: 'GitHub OAuth unavailable', message: err.message, variant: 'warning' });
    }
  };

  const handleOpenLinkRepo = async () => {
    setLinkRepoOpen(true);
    setLoadingRepos(true);
    try {
      const res = await githubService.listRepositories();
      const repos = res.data?.repositories || [];
      setAvailableRepos(repos);
      setSelectedRepoName(repos[0]?.fullName || '');
    } catch (err) {
      addToast({ title: 'Unable to fetch GitHub repositories', message: err.message, variant: 'error' });
      loadCodeData();
    } finally {
      setLoadingRepos(false);
    }
  };

  const handleLinkRepo = async (event) => {
    event.preventDefault();
    const repo = availableRepos.find((r) => r.fullName === selectedRepoName);
    if (!repo || !selectedProjectId) return;
    setLinkingRepo(true);
    try {
      await githubService.linkRepository({
        projectId: selectedProjectId,
        repoId: repo.repoId,
        fullName: repo.fullName,
        defaultBranch: repo.defaultBranch,
      });
      setLinkRepoOpen(false);
      addToast({ title: `Linked ${repo.fullName}`, variant: 'success' });
      loadCodeData();
    } catch (err) {
      addToast({ title: 'Repository link failed', message: err.message, variant: 'error' });
    } finally {
      setLinkingRepo(false);
    }
  };

  const handleSyncRepo = async (fullName) => {
    setSyncingRepo(fullName);
    try {
      const res = await githubService.syncRepository(fullName);
      addToast({
        title: 'Repository synchronized',
        message: `Synced ${res.data.syncedCount} events from ${fullName}.`,
        variant: 'success',
      });
      loadCodeData();
    } catch (err) {
      addToast({ title: 'Synchronization failed', message: err.message, variant: 'error' });
      loadCodeData();
    } finally {
      setSyncingRepo('');
    }
  };

  const handleUnlinkRepo = async (fullName) => {
    try {
      await githubService.unlinkRepository(fullName);
      addToast({ title: `Unlinked ${fullName}`, variant: 'info' });
      loadCodeData();
    } catch (err) {
      addToast({ title: 'Unlink failed', message: err.message, variant: 'error' });
    }
  };

  const handleLinkTaskSubmit = async (event) => {
    event.preventDefault();
    if (!linkTaskActivity || !selectedTaskId) return;
    try {
      await githubService.linkActivityToTask(linkTaskActivity.id, selectedTaskId);
      setLinkTaskActivity(null);
      addToast({ title: 'Linked activity to task', variant: 'success' });
      loadCodeData();
    } catch (err) {
      addToast({ title: 'Link failed', message: err.message, variant: 'error' });
    }
  };

  if (loading && !status) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-36 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-textPrimary">Code Activity & GitHub</h2>
          <p className="text-sm text-textSecondary mt-1">
            Synchronize commits, pull requests, and branches across linked project repositories.
          </p>
        </div>

        {isOwnerOrAdmin ? (
          <div className="flex items-center gap-2">
            {status?.connected ? (
              <Button variant="primary" leftIcon={Link2} onClick={handleOpenLinkRepo}>
                Link Repository
              </Button>
            ) : (
              <Button variant="primary" leftIcon={GitPullRequest} onClick={handleConnectGitHub}>
                {status?.status === 'revoked' ? 'Reconnect GitHub' : 'Connect GitHub'}
              </Button>
            )}
          </div>
        ) : null}
      </div>

      {error ? (
        <ErrorBanner title="Code activity unavailable" message={error} onRetry={loadCodeData} />
      ) : null}

      {status?.status === 'revoked' || status?.status === 'error' ? (
        <ErrorBanner
          title={
            status.status === 'revoked'
              ? 'GitHub permissions were revoked'
              : 'GitHub synchronization error'
          }
          message={status.lastError || 'Reconnect GitHub to resume repository sync.'}
          onRetry={isOwnerOrAdmin ? handleConnectGitHub : undefined}
        />
      ) : null}

      <Card
        title="GitHub Integration Status"
        actions={
          <Badge
            variant={
              status?.status === 'active'
                ? 'success'
                : status?.status === 'revoked' || status?.status === 'error'
                  ? 'danger'
                  : 'neutral'
            }
          >
            {status?.status || 'disconnected'}
          </Badge>
        }
      >
        {!status || status.status === 'disconnected' ? (
          <div className="text-sm text-textSecondary space-y-1.5">
            <p>No GitHub account is connected to this workspace yet.</p>
            {!status?.oauthConfigured ? (
              <p className="text-xs text-textMuted">
                Server OAuth credentials (`GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`) must be
                configured in `backend/.env` to complete interactive GitHub OAuth. Webhook ingestion
                remains available for linked integrations.
              </p>
            ) : null}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-textSecondary">
              <span>
                Connected account: <strong className="text-textPrimary">@{status.externalUsername}</strong>
              </span>
              {status.lastSyncedAt ? (
                <span>Last synced: {new Date(status.lastSyncedAt).toLocaleString()}</span>
              ) : null}
            </div>

            {status.linkedRepositories?.length > 0 ? (
              <div className="divide-y divide-borderDefault border-t border-borderDefault pt-2">
                {status.linkedRepositories.map((repo) => (
                  <div
                    key={repo.fullName}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-sm"
                  >
                    <div className="flex items-center gap-2">
                      <GitBranch className="h-4 w-4 text-textMuted" />
                      <span className="font-mono font-medium text-textPrimary">{repo.fullName}</span>
                      {repo.project ? <Badge variant="info">{repo.project.key}</Badge> : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={RefreshCw}
                        loading={syncingRepo === repo.fullName}
                        onClick={() => handleSyncRepo(repo.fullName)}
                      >
                        Sync Now
                      </Button>
                      {isOwnerOrAdmin ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Unlink ${repo.fullName}`}
                          onClick={() => handleUnlinkRepo(repo.fullName)}
                        >
                          <Trash2 className="h-4 w-4 text-[var(--status-danger-text)]" />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-textMuted">
                No repositories linked to projects yet. Click &ldquo;Link Repository&rdquo; to attach
                one.
              </p>
            )}
          </div>
        )}
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-md border border-borderDefault bg-subtle p-0.5 gap-0.5">
            {[
              { key: '', label: 'All Activity' },
              { key: 'commit', label: 'Commits' },
              { key: 'pull_request', label: 'Pull Requests' },
              { key: 'branch', label: 'Branches' },
            ].map((tab) => (
              <button
                key={tab.label}
                type="button"
                onClick={() => setActivityType(tab.key)}
                className={[
                  'px-3 h-8 text-xs font-medium rounded transition-colors',
                  activityType === tab.key
                    ? 'bg-surface text-textPrimary shadow-sm border border-borderDefault'
                    : 'text-textMuted hover:text-textPrimary',
                ].join(' ')}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="w-full sm:w-64">
            <Select
              aria-label="Filter code activity by project"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
            >
              <option value="">All Accessible Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.key} — {p.name}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </Card>

      {activities.length === 0 ? (
        <EmptyState
          icon={GitPullRequest}
          title="No code activity synchronized yet"
          description="Connect a GitHub repository or configure webhooks to stream commits, pull requests, and branches here."
        />
      ) : (
        <Card noPadding>
          <div className="divide-y divide-borderDefault">
            {activities.map((item) => {
              const Icon = TYPE_ICONS[item.activityType] || GitCommitHorizontal;
              return (
                <div
                  key={item.id}
                  className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <Icon className="h-4 w-4 text-textMuted mt-1 shrink-0" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sm font-medium text-textPrimary hover:text-accent inline-flex items-center gap-1"
                        >
                          <span>{item.title}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                        {item.prState ? (
                          <Badge
                            variant={
                              item.prState === 'merged'
                                ? 'success'
                                : item.prState === 'open'
                                  ? 'info'
                                  : 'neutral'
                            }
                          >
                            PR #{item.prNumber} · {item.prState}
                          </Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-textMuted mt-0.5 font-mono">
                        {item.repoFullName} · {item.authorUsername} ·{' '}
                        {new Date(item.occurredAt).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {item.linkedTasks?.map((t) => (
                      <Badge key={t.id} variant="info">
                        {t.taskKey}
                      </Badge>
                    ))}
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={Link2}
                      onClick={() => {
                        setLinkTaskActivity(item);
                        setSelectedTaskId(tasks[0]?.id || '');
                      }}
                    >
                      Link Task
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <Modal
        isOpen={linkRepoOpen}
        onClose={() => setLinkRepoOpen(false)}
        title="Link GitHub Repository to Project"
        footer={
          <>
            <Button variant="outline" onClick={() => setLinkRepoOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={linkingRepo}
              disabled={!selectedRepoName || !selectedProjectId}
              onClick={handleLinkRepo}
            >
              Link Repository
            </Button>
          </>
        }
      >
        {loadingRepos ? (
          <Skeleton className="h-24 w-full" />
        ) : (
          <form onSubmit={handleLinkRepo} className="space-y-4">
            <Select
              label="GitHub Repository"
              value={selectedRepoName}
              onChange={(e) => setSelectedRepoName(e.target.value)}
              options={availableRepos.map((r) => ({
                value: r.fullName,
                label: r.fullName,
              }))}
            />
            <Select
              label="Target Project"
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              options={projects.map((p) => ({
                value: p.id,
                label: `${p.key} — ${p.name}`,
              }))}
            />
          </form>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(linkTaskActivity)}
        onClose={() => setLinkTaskActivity(null)}
        title="Link Code Activity to Task"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setLinkTaskActivity(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!selectedTaskId}
              onClick={handleLinkTaskSubmit}
            >
              Link Task
            </Button>
          </>
        }
      >
        <form onSubmit={handleLinkTaskSubmit} className="space-y-3">
          <p className="text-xs text-textSecondary">{linkTaskActivity?.title}</p>
          <Select
            label="Task"
            value={selectedTaskId}
            onChange={(e) => setSelectedTaskId(e.target.value)}
            options={tasks.map((t) => ({
              value: t.id,
              label: `${t.taskKey} — ${t.title}`,
            }))}
          />
        </form>
      </Modal>
    </div>
  );
}
