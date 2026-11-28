import { useCallback, useEffect, useState } from 'react';
import { Calendar, CheckSquare, LayoutGrid, List, Plus, Search } from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  Select,
  Skeleton,
} from '../../components/ui/index.js';
import { CreateTaskModal } from '../../components/tasks/CreateTaskModal.jsx';
import { TaskBoardView } from '../../components/tasks/TaskBoardView.jsx';
import { TaskCalendarView } from '../../components/tasks/TaskCalendarView.jsx';
import { TaskDetailModal } from '../../components/tasks/TaskDetailModal.jsx';
import { TaskListView } from '../../components/tasks/TaskListView.jsx';
import { useDebounce } from '../../hooks/useDebounce.js';
import { useToast } from '../../hooks/useToast.js';
import { useWorkspace } from '../../hooks/useWorkspace.js';
import { projectService } from '../../services/projectService.js';
import { taskService } from '../../services/taskService.js';
import { workspaceService } from '../../services/workspaceService.js';

export function TasksWorkspacePage() {
  const { activeWorkspace, workspaceRole } = useWorkspace();
  const { addToast } = useToast();

  const [viewMode, setViewMode] = useState('board');
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [projectFilter, setProjectFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState(null);

  const loadWorkspaceData = useCallback(async () => {
    if (!activeWorkspace) return;
    setLoading(true);
    setError('');
    try {
      const [tasksRes, projectsRes, membersRes] = await Promise.all([
        taskService.listTasks({
          limit: 100,
          search: debouncedSearch,
          projectId: projectFilter,
          priority: priorityFilter,
          assigneeId: onlyMine ? 'me' : '',
        }),
        projectService.listProjects({ page: 1, limit: 100 }),
        workspaceRole !== 'guest'
          ? workspaceService.listMembers({ page: 1, limit: 100 })
          : Promise.resolve({ data: { members: [] } }),
      ]);
      setTasks(tasksRes.data?.tasks || []);
      setProjects(projectsRes.data?.projects || []);
      setMembers(membersRes.data?.members || []);
    } catch (err) {
      setError(err.message || 'Unable to load tasks.');
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace, debouncedSearch, onlyMine, priorityFilter, projectFilter, workspaceRole]);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  const handleStatusChange = async (taskId, nextStatus) => {
    const previous = tasks;
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status: nextStatus } : t)));
    try {
      await taskService.updateTask(taskId, { status: nextStatus });
      addToast({ title: 'Task status updated', variant: 'success' });
    } catch (err) {
      setTasks(previous);
      addToast({ title: 'Status update failed', message: err.message, variant: 'error' });
    }
  };

  const canCreate = workspaceRole !== 'guest' && projects.length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-textPrimary">Tasks</h2>
          <p className="text-sm text-textSecondary mt-1">
            Track deliverables across Kanban board, List, and Calendar views.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="inline-flex rounded-md border border-borderDefault bg-subtle p-0.5 gap-0.5"
            role="group"
            aria-label="Task view mode"
          >
            {[
              { key: 'board', label: 'Board', icon: LayoutGrid },
              { key: 'list', label: 'List', icon: List },
              { key: 'calendar', label: 'Calendar', icon: Calendar },
            ].map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => setViewMode(key)}
                className={[
                  'inline-flex items-center gap-1.5 px-3 h-8 text-xs font-medium rounded transition-colors',
                  viewMode === key
                    ? 'bg-surface text-textPrimary shadow-sm border border-borderDefault'
                    : 'text-textMuted hover:text-textPrimary',
                ].join(' ')}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {canCreate ? (
            <Button variant="primary" leftIcon={Plus} onClick={() => setCreateOpen(true)}>
              Create Task
            </Button>
          ) : null}
        </div>
      </div>

      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center">
          <Input
            placeholder="Search key, title, or label..."
            leftIcon={Search}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select
            aria-label="Filter by project"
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
          <Select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
          >
            <option value="">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </Select>
          <label className="flex items-center gap-2 text-sm text-textPrimary cursor-pointer px-1">
            <input
              type="checkbox"
              checked={onlyMine}
              onChange={(e) => setOnlyMine(e.target.checked)}
            />
            <span>Assigned to me only</span>
          </label>
        </div>
      </Card>

      {error ? (
        <ErrorBanner title="Failed to load tasks" message={error} onRetry={loadWorkspaceData} />
      ) : loading ? (
        <div className="space-y-4">
          <Skeleton className="h-64 w-full" />
        </div>
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title={projects.length === 0 ? 'Create a project first' : 'No tasks found'}
          description={
            projects.length === 0
              ? 'Tasks belong to projects. Create a project first to begin organizing tasks.'
              : 'No tasks match your filters yet.'
          }
          actionLabel={canCreate ? 'Create Task' : ''}
          onAction={canCreate ? () => setCreateOpen(true) : null}
        />
      ) : viewMode === 'board' ? (
        <TaskBoardView
          tasks={tasks}
          onSelectTask={(id) => setSelectedTaskId(id)}
          onStatusChange={handleStatusChange}
        />
      ) : viewMode === 'list' ? (
        <TaskListView
          tasks={tasks}
          onSelectTask={(id) => setSelectedTaskId(id)}
          onStatusChange={handleStatusChange}
        />
      ) : (
        <TaskCalendarView tasks={tasks} onSelectTask={(id) => setSelectedTaskId(id)} />
      )}

      <CreateTaskModal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        projects={projects}
        members={members}
        defaultProjectId={projectFilter}
        onCreated={loadWorkspaceData}
      />

      <TaskDetailModal
        taskId={selectedTaskId}
        isOpen={Boolean(selectedTaskId)}
        onClose={() => setSelectedTaskId(null)}
        allTasks={tasks}
        members={members}
        onUpdated={loadWorkspaceData}
        onDeleted={loadWorkspaceData}
      />
    </div>
  );
}
