import { AlertOctagon, CheckSquare } from 'lucide-react';
import { Badge, Card, UserAvatar } from '../ui/index.js';

const PRIORITY_VARIANTS = {
  low: 'neutral',
  medium: 'info',
  high: 'warning',
  critical: 'danger',
};

export function TaskListView({ tasks = [], onSelectTask, onStatusChange }) {
  return (
    <Card noPadding>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-subtle border-b border-borderDefault text-xs text-textMuted uppercase tracking-wide">
              <th className="py-3 px-4 font-semibold">Key</th>
              <th className="py-3 px-4 font-semibold">Title</th>
              <th className="py-3 px-4 font-semibold">Project</th>
              <th className="py-3 px-4 font-semibold">Status</th>
              <th className="py-3 px-4 font-semibold">Priority</th>
              <th className="py-3 px-4 font-semibold">Assignees</th>
              <th className="py-3 px-4 font-semibold">Due Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-borderDefault">
            {tasks.map((task) => (
              <tr
                key={task.id}
                onClick={() => onSelectTask?.(task.id)}
                className="hover:bg-subtle/60 cursor-pointer transition-colors"
              >
                <td className="py-3 px-4 font-mono text-xs text-textMuted whitespace-nowrap">
                  {task.taskKey}
                </td>
                <td className="py-3 px-4">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-textPrimary">{task.title}</span>
                    {(task.dependencies?.blockedBy?.length || 0) > 0 ? (
                      <AlertOctagon
                        className="h-3.5 w-3.5 text-[var(--status-danger-text)] shrink-0"
                        title="Blocked by dependency"
                      />
                    ) : null}
                    {task.subtaskStats?.total > 0 ? (
                      <span className="inline-flex items-center gap-1 text-xs text-textMuted tabular-nums">
                        <CheckSquare className="h-3 w-3" />
                        {task.subtaskStats.completed}/{task.subtaskStats.total}
                      </span>
                    ) : null}
                  </div>
                </td>
                <td className="py-3 px-4 text-xs text-textSecondary whitespace-nowrap">
                  {task.project?.name || '—'}
                </td>
                <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                  <select
                    aria-label={`Status for ${task.taskKey}`}
                    value={task.status}
                    onChange={(e) => onStatusChange?.(task.id, e.target.value)}
                    className="h-7 rounded border border-borderStrong bg-surface px-2 text-xs text-textPrimary"
                  >
                    <option value="todo">To Do</option>
                    <option value="in_progress">In Progress</option>
                    <option value="in_review">In Review</option>
                    <option value="blocked">Blocked</option>
                    <option value="done">Done</option>
                  </select>
                </td>
                <td className="py-3 px-4">
                  <Badge variant={PRIORITY_VARIANTS[task.priority] || 'neutral'}>
                    {task.priority}
                  </Badge>
                </td>
                <td className="py-3 px-4">
                  <div className="flex -space-x-1">
                    {(task.assignees || []).slice(0, 3).map((u) => (
                      <UserAvatar key={u.id || u} name={u.name || '?'} size="xs" />
                    ))}
                    {(task.assignees || []).length === 0 ? (
                      <span className="text-xs text-textMuted">Unassigned</span>
                    ) : null}
                  </div>
                </td>
                <td className="py-3 px-4 text-xs text-textSecondary tabular-nums whitespace-nowrap">
                  {task.dueDate ? new Date(task.dueDate).toLocaleDateString() : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
