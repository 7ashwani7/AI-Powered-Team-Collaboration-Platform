import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Calendar, FolderKanban, Plus, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  Modal,
  Select,
  Skeleton,
  Textarea,
} from '../../components/ui/index.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useDebounce } from '../../hooks/useDebounce.js';
import { useToast } from '../../hooks/useToast.js';
import { useWorkspace } from '../../hooks/useWorkspace.js';
import { projectService } from '../../services/projectService.js';
import { teamService } from '../../services/teamService.js';

const STATUS_BADGES = {
  planning: 'neutral',
  active: 'info',
  at_risk: 'warning',
  on_hold: 'neutral',
  completed: 'success',
  archived: 'neutral',
};

const PRIORITY_BADGES = {
  low: 'neutral',
  medium: 'info',
  high: 'warning',
  critical: 'danger',
};

export function ProjectsListPage() {
  const { user } = useAuth();
  const { activeWorkspace, workspaceRole } = useWorkspace();
  const { addToast } = useToast();

  const [projects, setProjects] = useState([]);
  const [teams, setTeams] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 0, total: 0, hasNext: false, hasPrev: false });
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [teamFilter, setTeamFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    name: '',
    key: '',
    description: '',
    status: 'planning',
    priority: 'medium',
    visibility: 'team',
    dueDate: '',
    assignedTeams: [],
  });

  const loadProjects = useCallback(async () => {
    if (!activeWorkspace) return;
    setLoading(true);
    setError('');
    try {
      const [projRes, teamRes] = await Promise.all([
        projectService.listProjects({
          page,
          limit: 18,
          search: debouncedSearch,
          status: statusFilter,
          priority: priorityFilter,
          teamId: teamFilter,
        }),
        teamService.listTeams({ page: 1, limit: 100 }),
      ]);
      setProjects(projRes.data?.projects || []);
      setMeta(projRes.meta || { page: 1, totalPages: 0, total: 0 });
      setTeams(teamRes.data?.teams || []);
    } catch (err) {
      setError(err.message || 'Unable to load projects.');
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace, debouncedSearch, page, priorityFilter, statusFilter, teamFilter]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const canCreate = workspaceRole !== 'guest' && user?.isEmailVerified;

  const toggleTeamSelection = (teamId) => {
    setForm((prev) => {
      const exists = prev.assignedTeams.includes(teamId);
      return {
        ...prev,
        assignedTeams: exists
          ? prev.assignedTeams.filter((id) => id !== teamId)
          : [...prev.assignedTeams, teamId],
      };
    });
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    setFormError('');
    if (form.name.trim().length < 2) {
      setFormError('Project name must be at least 2 characters.');
      return;
    }
    if (!/^[A-Z][A-Z0-9]{1,9}$/.test(form.key.trim().toUpperCase())) {
      setFormError('Project key must be 2-10 uppercase alphanumeric characters starting with a letter.');
      return;
    }

    setCreating(true);
    try {
      await projectService.createProject({
        name: form.name.trim(),
        key: form.key.trim().toUpperCase(),
        description: form.description.trim(),
        status: form.status,
        priority: form.priority,
        visibility: form.visibility,
        assignedTeams: form.assignedTeams,
        dueDate: form.dueDate ? new Date(`${form.dueDate}T23:59:59.000Z`).toISOString() : null,
      });
      setCreateOpen(false);
      setForm({
        name: '',
        key: '',
        description: '',
        status: 'planning',
        priority: 'medium',
        visibility: 'team',
        dueDate: '',
        assignedTeams: [],
      });
      addToast({ title: 'Project created', variant: 'success' });
      loadProjects();
    } catch (err) {
      setFormError(err.message || 'Unable to create project.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-textPrimary">Projects</h2>
          <p className="text-sm text-textSecondary mt-1">
            Manage initiatives, team assignments, deadlines, and live progress across{' '}
            <span className="font-medium text-textPrimary">{activeWorkspace?.name}</span>.
          </p>
        </div>

        {canCreate ? (
          <Button variant="primary" leftIcon={Plus} onClick={() => setCreateOpen(true)}>
            Create Project
          </Button>
        ) : null}
      </div>

      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Input
            placeholder="Search name or key..."
            leftIcon={Search}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <Select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Active & Planning (Exclude Archived)</option>
            <option value="planning">Planning</option>
            <option value="active">Active</option>
            <option value="at_risk">At Risk</option>
            <option value="on_hold">On Hold</option>
            <option value="completed">Completed</option>
            <option value="archived">Archived</option>
          </Select>
          <Select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </Select>
          <Select
            aria-label="Filter by team"
            value={teamFilter}
            onChange={(e) => {
              setTeamFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Teams</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.code})
              </option>
            ))}
          </Select>
        </div>
      </Card>

      {error ? (
        <ErrorBanner title="Unable to load projects" message={error} onRetry={loadProjects} />
      ) : loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects found"
          description={
            search || statusFilter || priorityFilter || teamFilter
              ? 'No projects match your selected filters.'
              : 'Create your first project to track tasks, deadlines, meetings, and code activity.'
          }
          actionLabel={canCreate ? 'Create Project' : ''}
          onAction={canCreate ? () => setCreateOpen(true) : null}
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {projects.map((project) => (
              <Link key={project.id} to={`/projects/${project.id}`} className="block group">
                <Card className="h-full transition-colors group-hover:border-[var(--accent-primary)] flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-xs font-mono text-textMuted">{project.key}</span>
                        <h3 className="text-base font-semibold text-textPrimary truncate mt-0.5">
                          {project.name}
                        </h3>
                      </div>
                      <Badge variant={STATUS_BADGES[project.status] || 'neutral'}>
                        {project.status}
                      </Badge>
                    </div>

                    <p className="text-xs text-textSecondary mt-2 line-clamp-2 min-h-[32px]">
                      {project.description || 'No project description provided.'}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 mt-3">
                      <Badge variant={PRIORITY_BADGES[project.priority] || 'neutral'}>
                        {project.priority}
                      </Badge>
                      {project.assignedTeams?.slice(0, 2).map((t) => (
                        <Badge key={t.id || t} variant="neutral">
                          {t.code || t.name}
                        </Badge>
                      ))}
                      {project.assignedTeams?.length > 2 ? (
                        <Badge variant="neutral">+{project.assignedTeams.length - 2}</Badge>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-borderDefault space-y-2">
                    <div className="flex items-center justify-between text-xs text-textMuted tabular-nums">
                      <span>
                        Progress ({project.progressStats?.completedTasks || 0}/
                        {project.progressStats?.totalTasks || 0})
                      </span>
                      <span>{project.progressStats?.progressPercent || 0}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded bg-borderDefault overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent-primary)]"
                        style={{ width: `${project.progressStats?.progressPercent || 0}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className="inline-flex items-center gap-1 text-textMuted">
                        <Calendar className="h-3.5 w-3.5" />
                        {project.dueDate
                          ? new Date(project.dueDate).toLocaleDateString()
                          : 'No deadline'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-accent font-medium">
                        Open <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>
                </Card>
              </Link>
            ))}
          </div>

          {meta.totalPages > 1 ? (
            <div className="flex items-center justify-between text-xs text-textSecondary">
              <span className="tabular-nums">
                Page {meta.page} of {meta.totalPages} ({meta.total} projects)
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!meta.hasPrev}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!meta.hasNext}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Project"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={creating} onClick={handleCreate}>
              Create Project
            </Button>
          </>
        }
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError ? <ErrorBanner title="Validation error" message={formError} /> : null}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <Input
                label="Project Name"
                required
                placeholder="e.g. Payment Gateway v2"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              />
            </div>
            <Input
              label="Key"
              required
              placeholder="e.g. PAY2"
              value={form.key}
              onChange={(e) => setForm((p) => ({ ...p, key: e.target.value.toUpperCase() }))}
            />
          </div>

          <Textarea
            label="Description"
            rows={3}
            placeholder="Scope, goals, and key milestones..."
            value={form.description}
            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
          />

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <Select
              label="Status"
              value={form.status}
              onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
              options={[
                { value: 'planning', label: 'Planning' },
                { value: 'active', label: 'Active' },
                { value: 'at_risk', label: 'At Risk' },
                { value: 'on_hold', label: 'On Hold' },
              ]}
            />
            <Select
              label="Priority"
              value={form.priority}
              onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))}
              options={[
                { value: 'low', label: 'Low' },
                { value: 'medium', label: 'Medium' },
                { value: 'high', label: 'High' },
                { value: 'critical', label: 'Critical' },
              ]}
            />
            <Select
              label="Visibility"
              value={form.visibility}
              onChange={(e) => setForm((p) => ({ ...p, visibility: e.target.value }))}
              options={[
                { value: 'team', label: 'Assigned Teams' },
                { value: 'workspace', label: 'Workspace' },
                { value: 'private', label: 'Private' },
              ]}
            />
            <Input
              label="Target Due Date"
              type="date"
              value={form.dueDate}
              onChange={(e) => setForm((p) => ({ ...p, dueDate: e.target.value }))}
            />
          </div>

          {teams.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-sm font-medium text-textPrimary">Assign Teams</p>
              <div className="max-h-36 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2.5 rounded-md border border-borderStrong bg-subtle/40">
                {teams.map((t) => (
                  <label key={t.id} className="flex items-center gap-2 text-xs text-textPrimary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.assignedTeams.includes(t.id)}
                      onChange={() => toggleTeamSelection(t.id)}
                    />
                    <span className="truncate">
                      {t.name} ({t.code})
                    </span>
                  </label>
                ))}
              </div>
            </div>
          ) : null}
        </form>
      </Modal>
    </div>
  );
}
