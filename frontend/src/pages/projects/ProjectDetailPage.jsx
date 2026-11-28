import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Calendar,
  Cpu,
  Edit3,
  LayoutGrid,
  List,
  Plus,
  Users,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Input,
  Modal,
  Select,
  Skeleton,
  Textarea,
} from '../../components/ui/index.js';
import { CreateTaskModal } from '../../components/tasks/CreateTaskModal.jsx';
import { TaskBoardView } from '../../components/tasks/TaskBoardView.jsx';
import { TaskCalendarView } from '../../components/tasks/TaskCalendarView.jsx';
import { TaskDetailModal } from '../../components/tasks/TaskDetailModal.jsx';
import { TaskListView } from '../../components/tasks/TaskListView.jsx';
import { useToast } from '../../hooks/useToast.js';
import { useWorkspace } from '../../hooks/useWorkspace.js';
import { projectService } from '../../services/projectService.js';
import { taskService } from '../../services/taskService.js';
import { teamService } from '../../services/teamService.js';
import { workspaceService } from '../../services/workspaceService.js';
import { aiService } from '../../services/aiService.js';

const STATUS_BADGES = {
  planning: 'neutral',
  active: 'info',
  at_risk: 'warning',
  on_hold: 'neutral',
  completed: 'success',
  archived: 'neutral',
};

export function ProjectDetailPage() {
  const { projectId } = useParams();
  const { workspaceRole } = useWorkspace();
  const { addToast } = useToast();

  const [data, setData] = useState(null);
  const [teams, setTeams] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('overview');
  const [taskView, setTaskView] = useState('board');

  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState(null);

  const [editOpen, setEditOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '',
    description: '',
    status: 'planning',
    priority: 'medium',
    visibility: 'team',
    dueDate: '',
    assignedTeams: [],
  });

  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [analyzingHealth, setAnalyzingHealth] = useState(false);
  const [aiHealthResult, setAiHealthResult] = useState(null);

  const loadProject = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [projRes, teamsRes, tasksRes, membersRes] = await Promise.all([
        projectService.getProject(projectId),
        teamService.listTeams({ page: 1, limit: 100 }),
        taskService.listTasks({ projectId, limit: 100 }),
        workspaceRole !== 'guest'
          ? workspaceService.listMembers({ page: 1, limit: 100 })
          : Promise.resolve({ data: { members: [] } }),
      ]);
      setData(projRes.data);
      setTeams(teamsRes.data?.teams || []);
      setTasks(tasksRes.data?.tasks || []);
      setMembers(membersRes.data?.members || []);
      const p = projRes.data.project;
      setEditForm({
        name: p.name,
        description: p.description || '',
        status: p.status === 'archived' ? 'active' : p.status,
        priority: p.priority,
        visibility: p.visibility,
        dueDate: p.dueDate ? new Date(p.dueDate).toISOString().slice(0, 10) : '',
        assignedTeams: (p.assignedTeams || []).map((t) => t.id || t),
      });
    } catch (err) {
      setError(err.message || 'Unable to load project.');
    } finally {
      setLoading(false);
    }
  }, [projectId, workspaceRole]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  const handleTaskStatusChange = async (taskId, nextStatus) => {
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status: nextStatus } : t)));
    try {
      await taskService.updateTask(taskId, { status: nextStatus });
      loadProject();
    } catch (err) {
      addToast({ title: 'Status update failed', message: err.message, variant: 'error' });
      loadProject();
    }
  };

  const handleSaveEdit = async (event) => {
    event.preventDefault();
    setSavingEdit(true);
    try {
      await projectService.updateProject(projectId, {
        name: editForm.name.trim(),
        description: editForm.description.trim(),
        status: editForm.status,
        priority: editForm.priority,
        visibility: editForm.visibility,
        assignedTeams: editForm.assignedTeams,
        dueDate: editForm.dueDate
          ? new Date(`${editForm.dueDate}T23:59:59.000Z`).toISOString()
          : null,
      });
      setEditOpen(false);
      addToast({ title: 'Project updated', variant: 'success' });
      loadProject();
    } catch (err) {
      addToast({ title: 'Unable to update project', message: err.message, variant: 'error' });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleArchiveToggle = async () => {
    if (!data?.project) return;
    const isArchived = data.project.status === 'archived';
    setArchiving(true);
    try {
      if (isArchived) {
        await projectService.restoreProject(projectId);
        addToast({ title: 'Project restored', variant: 'success' });
      } else {
        await projectService.archiveProject(projectId);
        addToast({ title: 'Project archived', variant: 'info' });
      }
      setArchiveConfirmOpen(false);
      loadProject();
    } catch (err) {
      addToast({ title: 'Action failed', message: err.message, variant: 'error' });
    } finally {
      setArchiving(false);
    }
  };

  const handleAnalyzeHealth = async () => {
    setAnalyzingHealth(true);
    try {
      const res = await aiService.analyzeProjectHealth(projectId);
      setAiHealthResult(res.data);
      addToast({ title: 'AI health analysis ready', variant: 'success' });
    } catch (err) {
      addToast({ title: 'Analysis failed', message: err.message, variant: 'error' });
    } finally {
      setAnalyzingHealth(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <Link to="/projects">
          <Button variant="outline" size="sm" leftIcon={ArrowLeft}>
            Back to Projects
          </Button>
        </Link>
        <ErrorBanner title="Project unavailable" message={error} onRetry={loadProject} />
      </div>
    );
  }

  const { project, permissions, activity } = data;
  const isArchived = project.status === 'archived';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/projects"
            className="inline-flex items-center gap-1.5 text-xs text-textMuted hover:text-textPrimary mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Projects</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-subtle border border-borderDefault text-textMuted">
              {project.key}
            </span>
            <h2 className="text-2xl font-semibold text-textPrimary">{project.name}</h2>
            <Badge variant={STATUS_BADGES[project.status] || 'neutral'}>{project.status}</Badge>
            <Badge variant={project.priority === 'critical' ? 'danger' : 'info'}>
              {project.priority} priority
            </Badge>
          </div>
          <p className="text-sm text-textSecondary mt-1.5 max-w-3xl">
            {project.description || 'No project description provided.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!isArchived ? (
            <Button
              variant="outline"
              leftIcon={Cpu}
              loading={analyzingHealth}
              onClick={handleAnalyzeHealth}
            >
              Analyze Health
            </Button>
          ) : null}
          {permissions.canEdit && !isArchived ? (
            <>
              <Button variant="primary" leftIcon={Plus} onClick={() => setCreateTaskOpen(true)}>
                New Task
              </Button>
              <Button variant="outline" leftIcon={Edit3} onClick={() => setEditOpen(true)}>
                Edit Project
              </Button>
            </>
          ) : null}
          {permissions.canArchive ? (
            <Button
              variant={isArchived ? 'primary' : 'outline'}
              leftIcon={isArchived ? ArchiveRestore : Archive}
              onClick={() => setArchiveConfirmOpen(true)}
            >
              {isArchived ? 'Restore' : 'Archive'}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="border-b border-borderDefault flex gap-6 text-sm">
        {[
          { key: 'overview', label: 'Overview' },
          { key: 'tasks', label: `Tasks (${tasks.length})` },
          { key: 'activity', label: `Activity Timeline (${activity.length})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={[
              'pb-2.5 border-b-2 font-medium transition-colors',
              activeTab === tab.key
                ? 'border-[var(--accent-primary)] text-accent-text'
                : 'border-transparent text-textSecondary hover:text-textPrimary',
            ].join(' ')}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {aiHealthResult?.insight ? (
              <Card
                title="AI Project Health Assessment"
                actions={
                  <Badge
                    variant={
                      aiHealthResult.insight.healthStatus === 'healthy'
                        ? 'success'
                        : aiHealthResult.insight.healthStatus === 'critical'
                          ? 'danger'
                          : 'warning'
                    }
                  >
                    {aiHealthResult.insight.healthStatus.replace('_', ' ')}
                  </Badge>
                }
              >
                <div className="space-y-3 text-sm">
                  <p className="text-textPrimary">{aiHealthResult.insight.summary}</p>
                  {aiHealthResult.recommendations?.length > 0 ? (
                    <div className="pt-2 border-t border-borderDefault flex items-center justify-between gap-2 text-xs">
                      <span className="text-textSecondary">
                        {aiHealthResult.recommendations.length} recommendation(s) queued for human
                        review.
                      </span>
                      <Link
                        to="/ai-recommendations"
                        className="font-medium text-accent-text hover:underline"
                      >
                        Review &amp; Approve
                      </Link>
                    </div>
                  ) : null}
                </div>
              </Card>
            ) : null}
            <Card title="Delivery Progress">
            <div className="space-y-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-textSecondary">
                  Completed {project.progressStats?.completedTasks || 0} of{' '}
                  {project.progressStats?.totalTasks || 0} tasks
                </span>
                <span className="font-semibold text-textPrimary tabular-nums">
                  {project.progressStats?.progressPercent || 0}%
                </span>
              </div>
              <div className="h-2.5 w-full rounded bg-borderDefault overflow-hidden">
                <div
                  className="h-full bg-[var(--accent-primary)]"
                  style={{ width: `${project.progressStats?.progressPercent || 0}%` }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-borderDefault text-xs">
                <div>
                  <p className="text-textMuted">Owner</p>
                  <p className="font-medium text-textPrimary mt-0.5">
                    {project.owner?.name || 'Workspace Owner'}
                  </p>
                </div>
                <div>
                  <p className="text-textMuted">Visibility</p>
                  <p className="font-medium text-textPrimary capitalize mt-0.5">
                    {project.visibility}
                  </p>
                </div>
                <div>
                  <p className="text-textMuted">Target Deadline</p>
                  <p className="font-medium text-textPrimary mt-0.5 inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-textMuted" />
                    {project.dueDate ? new Date(project.dueDate).toLocaleDateString() : 'Not set'}
                  </p>
                </div>
              </div>
            </div>
          </Card>
          </div>

          <Card title={`Assigned Teams (${project.assignedTeams?.length || 0})`}>
            {project.assignedTeams?.length ? (
              <div className="space-y-2">
                {project.assignedTeams.map((team) => (
                  <Link
                    key={team.id || team}
                    to={`/teams/${team.id || team}`}
                    className="flex items-center justify-between p-2.5 rounded-md border border-borderDefault hover:bg-subtle transition-colors"
                  >
                    <span className="flex items-center gap-2 text-sm font-medium text-textPrimary">
                      <Users className="h-4 w-4 text-textMuted" />
                      {team.name}
                    </span>
                    <Badge variant="neutral">{team.code}</Badge>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-sm text-textMuted">No teams assigned to this project yet.</p>
            )}
          </Card>
        </div>
      ) : activeTab === 'tasks' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-md border border-borderDefault bg-subtle p-0.5 gap-0.5">
              {[
                { key: 'board', label: 'Board', icon: LayoutGrid },
                { key: 'list', label: 'List', icon: List },
                { key: 'calendar', label: 'Calendar', icon: Calendar },
              ].map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTaskView(key)}
                  className={[
                    'inline-flex items-center gap-1.5 px-3 h-8 text-xs font-medium rounded transition-colors',
                    taskView === key
                      ? 'bg-surface text-textPrimary shadow-sm border border-borderDefault'
                      : 'text-textMuted hover:text-textPrimary',
                  ].join(' ')}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {tasks.length === 0 ? (
            <EmptyState
              title="No tasks in this project yet"
              description="Create tasks to track progress on Kanban, List, and Calendar views."
              actionLabel={permissions.canEdit && !isArchived ? 'Create Task' : ''}
              onAction={
                permissions.canEdit && !isArchived ? () => setCreateTaskOpen(true) : null
              }
            />
          ) : taskView === 'board' ? (
            <TaskBoardView
              tasks={tasks}
              onSelectTask={(id) => setSelectedTaskId(id)}
              onStatusChange={handleTaskStatusChange}
            />
          ) : taskView === 'list' ? (
            <TaskListView
              tasks={tasks}
              onSelectTask={(id) => setSelectedTaskId(id)}
              onStatusChange={handleTaskStatusChange}
            />
          ) : (
            <TaskCalendarView tasks={tasks} onSelectTask={(id) => setSelectedTaskId(id)} />
          )}
        </div>
      ) : (
        <Card title="Project Activity Timeline">
          {activity.length === 0 ? (
            <p className="text-sm text-textMuted">No activity recorded yet.</p>
          ) : (
            <ul className="space-y-3">
              {activity.map((item) => (
                <li key={item.id} className="flex items-start gap-2.5 text-sm">
                  <Activity className="h-4 w-4 text-textMuted mt-0.5 shrink-0" />
                  <div>
                    <p className="text-textPrimary">{item.summary}</p>
                    <p className="text-xs text-textMuted mt-0.5">
                      {new Date(item.createdAt).toLocaleString()}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <CreateTaskModal
        isOpen={createTaskOpen}
        onClose={() => setCreateTaskOpen(false)}
        projects={[project]}
        members={members}
        defaultProjectId={project.id}
        onCreated={loadProject}
      />

      <TaskDetailModal
        taskId={selectedTaskId}
        isOpen={Boolean(selectedTaskId)}
        onClose={() => setSelectedTaskId(null)}
        allTasks={tasks}
        members={members}
        onUpdated={loadProject}
        onDeleted={loadProject}
      />

      <Modal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Project"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={savingEdit} onClick={handleSaveEdit}>
              Save Changes
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <Input
            label="Project Name"
            required
            value={editForm.name}
            onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))}
          />
          <Textarea
            label="Description"
            rows={3}
            value={editForm.description}
            onChange={(e) => setEditForm((p) => ({ ...p, description: e.target.value }))}
          />
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <Select
              label="Status"
              value={editForm.status}
              onChange={(e) => setEditForm((p) => ({ ...p, status: e.target.value }))}
              options={[
                { value: 'planning', label: 'Planning' },
                { value: 'active', label: 'Active' },
                { value: 'at_risk', label: 'At Risk' },
                { value: 'on_hold', label: 'On Hold' },
                { value: 'completed', label: 'Completed' },
              ]}
            />
            <Select
              label="Priority"
              value={editForm.priority}
              onChange={(e) => setEditForm((p) => ({ ...p, priority: e.target.value }))}
              options={[
                { value: 'low', label: 'Low' },
                { value: 'medium', label: 'Medium' },
                { value: 'high', label: 'High' },
                { value: 'critical', label: 'Critical' },
              ]}
            />
            <Select
              label="Visibility"
              value={editForm.visibility}
              onChange={(e) => setEditForm((p) => ({ ...p, visibility: e.target.value }))}
              options={[
                { value: 'team', label: 'Assigned Teams' },
                { value: 'workspace', label: 'Workspace' },
                { value: 'private', label: 'Private' },
              ]}
            />
            <Input
              label="Target Due Date"
              type="date"
              value={editForm.dueDate}
              onChange={(e) => setEditForm((p) => ({ ...p, dueDate: e.target.value }))}
            />
          </div>

          {teams.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-sm font-medium text-textPrimary">Assigned Teams</p>
              <div className="max-h-36 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2.5 rounded-md border border-borderStrong bg-subtle/40">
                {teams.map((t) => (
                  <label key={t.id} className="flex items-center gap-2 text-xs text-textPrimary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editForm.assignedTeams.includes(t.id)}
                      onChange={() =>
                        setEditForm((prev) => ({
                          ...prev,
                          assignedTeams: prev.assignedTeams.includes(t.id)
                            ? prev.assignedTeams.filter((id) => id !== t.id)
                            : [...prev.assignedTeams, t.id],
                        }))
                      }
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

      <ConfirmDialog
        isOpen={archiveConfirmOpen}
        onClose={() => setArchiveConfirmOpen(false)}
        onConfirm={handleArchiveToggle}
        loading={archiving}
        variant={isArchived ? 'primary' : 'danger'}
        title={isArchived ? 'Restore Project?' : 'Archive Project?'}
        description={
          isArchived
            ? `Restore "${project.name}" back to active status?`
            : `Archive "${project.name}"? Archived projects are hidden from default views while preserving all history.`
        }
        confirmLabel={isArchived ? 'Restore Project' : 'Archive Project'}
      />
    </div>
  );
}
