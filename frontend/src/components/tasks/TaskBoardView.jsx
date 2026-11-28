import { AlertOctagon, Calendar, CheckSquare, Paperclip } from 'lucide-react';
import { Badge, UserAvatar } from '../ui/index.js';

const COLUMNS = [
  { key: 'todo', label: 'To Do', badge: 'neutral' },
  { key: 'in_progress', label: 'In Progress', badge: 'info' },
  { key: 'in_review', label: 'In Review', badge: 'info' },
  { key: 'blocked', label: 'Blocked', badge: 'danger' },
  { key: 'done', label: 'Done', badge: 'success' },
];

const PRIORITY_VARIANTS = {
  low: 'neutral',
  medium: 'info',
  high: 'warning',
  critical: 'danger',
};

export function TaskBoardView({ tasks = [], onSelectTask, onStatusChange }) {
  const handleDragStart = (event, taskId) => {
    event.dataTransfer.setData('text/plain', taskId);
  };

  const handleDrop = (event, nextStatus) => {
    event.preventDefault();
    const taskId = event.dataTransfer.getData('text/plain');
    if (taskId) {
      onStatusChange?.(taskId, nextStatus);
    }
  };

  return (
    <div className="flex gap-4 overflow-x-auto pb-2">
      {COLUMNS.map((col) => {
        const colTasks = tasks.filter((t) => t.status === col.key);
        return (
          <div
            key={col.key}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => handleDrop(e, col.key)}
            className="w-72 shrink-0 rounded-lg border border-borderDefault bg-subtle/40 flex flex-col max-h-[72vh]"
          >
            <div className="px-3.5 py-2.5 border-b border-borderDefault bg-surface rounded-t-lg flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-textPrimary">{col.label}</span>
                <Badge variant={col.badge}>{colTasks.length}</Badge>
              </div>
            </div>

            <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
              {colTasks.length === 0 ? (
                <p className="text-xs text-textMuted text-center py-6 border border-dashed border-borderDefault rounded-md">
                  No tasks
                </p>
              ) : (
                colTasks.map((task) => {
                  const hasBlockers = (task.dependencies?.blockedBy?.length || 0) > 0;
                  return (
                    <div
                      key={task.id}
                      draggable
                      onDragStart={(e) => handleDragStart(e, task.id)}
                      className="p-3 rounded-md border border-borderDefault bg-surface hover:border-[var(--accent-primary)] transition-colors space-y-2 cursor-pointer"
                      onClick={() => onSelectTask?.(task.id)}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono text-textMuted">{task.taskKey}</span>
                        <Badge variant={PRIORITY_VARIANTS[task.priority] || 'neutral'}>
                          {task.priority}
                        </Badge>
                      </div>

                      <p className="text-sm font-medium text-textPrimary leading-snug">
                        {task.title}
                      </p>

                      {task.labels?.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {task.labels.slice(0, 3).map((label) => (
                            <span
                              key={label}
                              className="px-1.5 py-0.5 text-[10px] rounded bg-subtle text-textSecondary border border-borderDefault"
                            >
                              {label}
                            </span>
                          ))}
                        </div>
                      ) : null}

                      <div className="flex items-center justify-between pt-2 border-t border-borderDefault text-xs text-textMuted">
                        <div className="flex items-center gap-2">
                          {hasBlockers ? (
                            <span
                              title="Blocked by dependency"
                              className="inline-flex items-center text-[var(--status-danger-text)]"
                            >
                              <AlertOctagon className="h-3.5 w-3.5" />
                            </span>
                          ) : null}
                          {task.subtaskStats?.total > 0 ? (
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <CheckSquare className="h-3.5 w-3.5" />
                              {task.subtaskStats.completed}/{task.subtaskStats.total}
                            </span>
                          ) : null}
                          {task.attachments?.length > 0 ? (
                            <span className="inline-flex items-center gap-0.5 tabular-nums">
                              <Paperclip className="h-3.5 w-3.5" />
                              {task.attachments.length}
                            </span>
                          ) : null}
                          {task.dueDate ? (
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Calendar className="h-3.5 w-3.5" />
                              {new Date(task.dueDate).toLocaleDateString()}
                            </span>
                          ) : null}
                        </div>

                        <div className="flex -space-x-1">
                          {(task.assignees || []).slice(0, 2).map((u) => (
                            <UserAvatar key={u.id || u} name={u.name || '?'} size="xs" />
                          ))}
                        </div>
                      </div>

                      <div
                        className="pt-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <select
                          aria-label={`Status for ${task.taskKey}`}
                          value={task.status}
                          onChange={(e) => onStatusChange?.(task.id, e.target.value)}
                          className="w-full h-7 rounded bg-subtle border border-borderDefault px-2 text-[11px] text-textSecondary"
                        >
                          {COLUMNS.map((opt) => (
                            <option key={opt.key} value={opt.key}>
                              Move to {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
