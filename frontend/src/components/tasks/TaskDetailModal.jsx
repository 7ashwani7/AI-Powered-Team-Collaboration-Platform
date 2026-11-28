import { useCallback, useEffect, useState } from 'react';
import {
  AlertOctagon,
  Download,
  Link2,
  MessageSquare,
  Paperclip,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  ConfirmDialog,
  ErrorBanner,
  Input,
  Modal,
  Select,
  Skeleton,
  Textarea,
  UserAvatar,
} from '../ui/index.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useToast } from '../../hooks/useToast.js';
import { taskService } from '../../services/taskService.js';

export function TaskDetailModal({
  taskId,
  isOpen,
  onClose,
  allTasks = [],
  members = [],
  onUpdated,
  onDeleted,
}) {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editStatus, setEditStatus] = useState('todo');
  const [editPriority, setEditPriority] = useState('medium');
  const [editDueDate, setEditDueDate] = useState('');
  const [editLabelsText, setEditLabelsText] = useState('');
  const [editAssignees, setEditAssignees] = useState([]);
  const [saving, setSaving] = useState(false);

  const [newSubtask, setNewSubtask] = useState('');
  const [addingSubtask, setAddingSubtask] = useState(false);

  const [depTargetId, setDepTargetId] = useState('');
  const [depRelation, setDepRelation] = useState('blocked_by');
  const [addingDep, setAddingDep] = useState(false);

  const [newComment, setNewComment] = useState('');
  const [addingComment, setAddingComment] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadTask = useCallback(async () => {
    if (!taskId || !isOpen) return;
    setLoading(true);
    setError('');
    try {
      const res = await taskService.getTask(taskId);
      setDetails(res.data);
      const t = res.data.task;
      setEditTitle(t.title);
      setEditDescription(t.description || '');
      setEditStatus(t.status);
      setEditPriority(t.priority);
      setEditDueDate(t.dueDate ? new Date(t.dueDate).toISOString().slice(0, 10) : '');
      setEditLabelsText((t.labels || []).join(', '));
      setEditAssignees((t.assignees || []).map((a) => a.id || a));
    } catch (err) {
      setError(err.message || 'Unable to load task details.');
    } finally {
      setLoading(false);
    }
  }, [isOpen, taskId]);

  useEffect(() => {
    loadTask();
  }, [loadTask]);

  const handleSaveTask = async (event) => {
    event.preventDefault();
    if (editTitle.trim().length < 2) {
      addToast({ title: 'Title must be at least 2 characters.', variant: 'error' });
      return;
    }
    setSaving(true);
    try {
      const labels = editLabelsText
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);

      await taskService.updateTask(taskId, {
        title: editTitle.trim(),
        description: editDescription.trim(),
        status: editStatus,
        priority: editPriority,
        labels,
        assignees: editAssignees,
        dueDate: editDueDate ? new Date(`${editDueDate}T23:59:59.000Z`).toISOString() : null,
      });
      addToast({ title: 'Task saved', variant: 'success' });
      await loadTask();
      onUpdated?.();
    } catch (err) {
      addToast({ title: 'Unable to update task', message: err.message, variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleAddSubtask = async (event) => {
    event.preventDefault();
    if (!newSubtask.trim()) return;
    setAddingSubtask(true);
    try {
      await taskService.createSubtask(taskId, { title: newSubtask.trim() });
      setNewSubtask('');
      await loadTask();
      onUpdated?.();
    } catch (err) {
      addToast({ title: 'Subtask failed', message: err.message, variant: 'error' });
    } finally {
      setAddingSubtask(false);
    }
  };

  const handleToggleSubtask = async (sub) => {
    try {
      await taskService.updateSubtask(taskId, sub.id, { isCompleted: !sub.isCompleted });
      await loadTask();
      onUpdated?.();
    } catch (err) {
      addToast({ title: 'Subtask update failed', message: err.message, variant: 'error' });
    }
  };

  const handleDeleteSubtask = async (subtaskId) => {
    try {
      await taskService.deleteSubtask(taskId, subtaskId);
      await loadTask();
      onUpdated?.();
    } catch (err) {
      addToast({ title: 'Subtask deletion failed', message: err.message, variant: 'error' });
    }
  };

  const handleAddDependency = async (event) => {
    event.preventDefault();
    if (!depTargetId) return;
    setAddingDep(true);
    try {
      await taskService.addDependency(taskId, {
        targetTaskId: depTargetId,
        relation: depRelation,
      });
      setDepTargetId('');
      addToast({ title: 'Dependency linked', variant: 'success' });
      await loadTask();
      onUpdated?.();
    } catch (err) {
      addToast({ title: 'Dependency rejected', message: err.message, variant: 'error' });
    } finally {
      setAddingDep(false);
    }
  };

  const handleRemoveDependency = async (targetTaskId) => {
    try {
      await taskService.removeDependency(taskId, targetTaskId);
      await loadTask();
      onUpdated?.();
    } catch (err) {
      addToast({ title: 'Unable to remove dependency', message: err.message, variant: 'error' });
    }
  };

  const handleAddComment = async (event) => {
    event.preventDefault();
    if (!newComment.trim()) return;
    setAddingComment(true);
    try {
      await taskService.addComment(taskId, { body: newComment.trim() });
      setNewComment('');
      await loadTask();
    } catch (err) {
      addToast({ title: 'Comment failed', message: err.message, variant: 'error' });
    } finally {
      setAddingComment(false);
    }
  };

  const handleDeleteComment = async (commentId) => {
    try {
      await taskService.deleteComment(taskId, commentId);
      await loadTask();
    } catch (err) {
      addToast({ title: 'Unable to delete comment', message: err.message, variant: 'error' });
    }
  };

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      await taskService.uploadAttachment(taskId, file);
      addToast({ title: 'Attachment uploaded', variant: 'success' });
      await loadTask();
      onUpdated?.();
    } catch (err) {
      addToast({ title: 'Upload failed', message: err.message, variant: 'error' });
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  const handleDownloadAttachment = async (att) => {
    try {
      const blob = await taskService.downloadAttachment(taskId, att.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = att.originalName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      addToast({ title: 'Download failed', message: err.message, variant: 'error' });
    }
  };

  const handleDeleteAttachment = async (attachmentId) => {
    try {
      await taskService.deleteAttachment(taskId, attachmentId);
      await loadTask();
      onUpdated?.();
    } catch (err) {
      addToast({ title: 'Delete failed', message: err.message, variant: 'error' });
    }
  };

  const handleDeleteTask = async () => {
    setDeleting(true);
    try {
      await taskService.deleteTask(taskId);
      setDeleteOpen(false);
      addToast({ title: 'Task deleted', variant: 'info' });
      onDeleted?.();
      onClose();
    } catch (err) {
      addToast({ title: 'Delete failed', message: err.message, variant: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  const task = details?.task;
  const subtasks = details?.subtasks || [];
  const comments = details?.comments || [];
  const dependencyChoices = allTasks.filter((t) => t.id !== taskId);

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={task ? `${task.taskKey} · Task Details` : 'Task Details'}
        size="xl"
        footer={
          task ? (
            <div className="w-full flex items-center justify-between">
              <Button variant="danger" size="sm" leftIcon={Trash2} onClick={() => setDeleteOpen(true)}>
                Delete Task
              </Button>
              <div className="flex items-center gap-2">
                <Button variant="outline" onClick={onClose}>
                  Close
                </Button>
                <Button variant="primary" loading={saving} onClick={handleSaveTask}>
                  Save Changes
                </Button>
              </div>
            </div>
          ) : null
        }
      >
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : error ? (
          <ErrorBanner title="Unable to load task" message={error} onRetry={loadTask} />
        ) : task ? (
          <div className="space-y-6">
            <form onSubmit={handleSaveTask} className="space-y-4">
              <Input
                label="Title"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
              />
              <Textarea
                label="Description"
                rows={3}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Select
                  label="Status"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                  options={[
                    { value: 'todo', label: 'To Do' },
                    { value: 'in_progress', label: 'In Progress' },
                    { value: 'in_review', label: 'In Review' },
                    { value: 'blocked', label: 'Blocked' },
                    { value: 'done', label: 'Done' },
                  ]}
                />
                <Select
                  label="Priority"
                  value={editPriority}
                  onChange={(e) => setEditPriority(e.target.value)}
                  options={[
                    { value: 'low', label: 'Low' },
                    { value: 'medium', label: 'Medium' },
                    { value: 'high', label: 'High' },
                    { value: 'critical', label: 'Critical' },
                  ]}
                />
                <Input
                  label="Due Date"
                  type="date"
                  value={editDueDate}
                  onChange={(e) => setEditDueDate(e.target.value)}
                />
              </div>

              <Input
                label="Labels"
                value={editLabelsText}
                onChange={(e) => setEditLabelsText(e.target.value)}
                placeholder="api, security"
              />

              {members.length > 0 ? (
                <div className="space-y-1.5">
                  <p className="text-sm font-medium text-textPrimary">Assignees</p>
                  <div className="max-h-28 overflow-y-auto grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-2 rounded-md border border-borderStrong bg-subtle/40">
                    {members.map((m) => (
                      <label
                        key={m.userId}
                        className="flex items-center gap-2 text-xs text-textPrimary cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={editAssignees.includes(m.userId)}
                          onChange={() =>
                            setEditAssignees((prev) =>
                              prev.includes(m.userId)
                                ? prev.filter((id) => id !== m.userId)
                                : [...prev, m.userId]
                            )
                          }
                        />
                        <span className="truncate">{m.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ) : null}
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-borderDefault">
              {/* Subtasks */}
              <div className="space-y-3">
                <h4 className="text-sm font-semibold text-textPrimary">
                  Subtasks ({subtasks.filter((s) => s.isCompleted).length}/{subtasks.length})
                </h4>
                <form onSubmit={handleAddSubtask} className="flex gap-2">
                  <div className="flex-1">
                    <Input
                      placeholder="Add subtask..."
                      value={newSubtask}
                      onChange={(e) => setNewSubtask(e.target.value)}
                    />
                  </div>
                  <Button type="submit" variant="outline" size="md" loading={addingSubtask}>
                    <Plus className="h-4 w-4" />
                  </Button>
                </form>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {subtasks.length === 0 ? (
                    <p className="text-xs text-textMuted">No subtasks added yet.</p>
                  ) : (
                    subtasks.map((sub) => (
                      <div
                        key={sub.id}
                        className="flex items-center justify-between gap-2 p-2 rounded border border-borderDefault bg-subtle/40 text-xs"
                      >
                        <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                          <input
                            type="checkbox"
                            checked={sub.isCompleted}
                            onChange={() => handleToggleSubtask(sub)}
                          />
                          <span
                            className={[
                              'truncate',
                              sub.isCompleted ? 'line-through text-textMuted' : 'text-textPrimary',
                            ].join(' ')}
                          >
                            {sub.title}
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() => handleDeleteSubtask(sub.id)}
                          aria-label={`Delete subtask ${sub.title}`}
                          className="text-textMuted hover:text-[var(--status-danger-text)]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Dependencies */}
              <div className="space-y-3">
                <h4 className="text-sm font-semibold text-textPrimary flex items-center gap-1.5">
                  <Link2 className="h-4 w-4" />
                  Dependencies
                </h4>
                <form onSubmit={handleAddDependency} className="flex flex-wrap gap-2">
                  <select
                    aria-label="Dependency relation"
                    value={depRelation}
                    onChange={(e) => setDepRelation(e.target.value)}
                    className="h-9 rounded-md border border-borderStrong bg-surface px-2 text-xs text-textPrimary"
                  >
                    <option value="blocked_by">Blocked by</option>
                    <option value="blocks">Blocks</option>
                  </select>
                  <select
                    aria-label="Dependency task"
                    value={depTargetId}
                    onChange={(e) => setDepTargetId(e.target.value)}
                    className="flex-1 min-w-[140px] h-9 rounded-md border border-borderStrong bg-surface px-2 text-xs text-textPrimary"
                  >
                    <option value="">Select task...</option>
                    {dependencyChoices.map((choice) => (
                      <option key={choice.id} value={choice.id}>
                        {choice.taskKey} — {choice.title}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="submit"
                    variant="outline"
                    size="md"
                    disabled={!depTargetId}
                    loading={addingDep}
                  >
                    Link
                  </Button>
                </form>

                <div className="space-y-1.5 text-xs">
                  {task.dependencies?.blockedBy?.map((dep) => (
                    <div
                      key={`in-${dep.id}`}
                      className="flex items-center justify-between p-2 rounded border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)]/40"
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <AlertOctagon className="h-3.5 w-3.5 text-[var(--status-danger-text)] shrink-0" />
                        <span>
                          Blocked by <strong>{dep.taskKey}</strong> ({dep.status})
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveDependency(dep.id)}
                        className="text-textMuted hover:text-textPrimary"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  {task.dependencies?.blocks?.map((dep) => (
                    <div
                      key={`out-${dep.id}`}
                      className="flex items-center justify-between p-2 rounded border border-borderDefault bg-subtle/40"
                    >
                      <span className="truncate">
                        Blocks <strong>{dep.taskKey}</strong> ({dep.status})
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveDependency(dep.id)}
                        className="text-textMuted hover:text-textPrimary"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  {!task.dependencies?.blockedBy?.length && !task.dependencies?.blocks?.length ? (
                    <p className="text-textMuted">No task dependencies linked.</p>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Attachments */}
            <div className="pt-4 border-t border-borderDefault space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-textPrimary flex items-center gap-1.5">
                  <Paperclip className="h-4 w-4" />
                  Attachments ({task.attachments?.length || 0})
                </h4>
                <label className="inline-flex items-center gap-1.5 px-3 h-8 rounded-md border border-borderStrong bg-surface text-xs font-medium text-textPrimary hover:bg-subtle cursor-pointer">
                  <Paperclip className="h-3.5 w-3.5" />
                  <span>{uploading ? 'Uploading...' : 'Attach File'}</span>
                  <input type="file" className="hidden" onChange={handleFileChange} disabled={uploading} />
                </label>
              </div>
              {task.attachments?.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {task.attachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded border border-borderDefault bg-subtle/40 text-xs"
                    >
                      <span className="truncate text-textPrimary font-medium">
                        {att.originalName}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDownloadAttachment(att)}
                          aria-label={`Download ${att.originalName}`}
                          className="p-1 text-accent hover:bg-subtle rounded"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAttachment(att.id)}
                          aria-label={`Delete ${att.originalName}`}
                          className="p-1 text-textMuted hover:text-[var(--status-danger-text)] rounded"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-textMuted">No files attached.</p>
              )}
            </div>

            {/* Comments */}
            <div className="pt-4 border-t border-borderDefault space-y-3">
              <h4 className="text-sm font-semibold text-textPrimary flex items-center gap-1.5">
                <MessageSquare className="h-4 w-4" />
                Comments ({comments.length})
              </h4>

              <div className="space-y-2.5 max-h-56 overflow-y-auto">
                {comments.length === 0 ? (
                  <p className="text-xs text-textMuted">No comments yet.</p>
                ) : (
                  comments.map((comment) => (
                    <div
                      key={comment.id}
                      className="p-3 rounded-md border border-borderDefault bg-subtle/40 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <UserAvatar name={comment.author?.name || '?'} size="xs" />
                          <span className="text-xs font-semibold text-textPrimary">
                            {comment.author?.name || 'Member'}
                          </span>
                          <span className="text-[11px] text-textMuted">
                            {new Date(comment.createdAt).toLocaleString()}
                          </span>
                          {comment.isEdited ? <Badge variant="neutral">edited</Badge> : null}
                        </div>

                        {comment.authorId === user?.id ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteComment(comment.id)}
                            aria-label="Delete comment"
                            className="text-textMuted hover:text-[var(--status-danger-text)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                      <p className="text-xs text-textSecondary whitespace-pre-wrap">{comment.body}</p>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleAddComment} className="flex gap-2">
                <div className="flex-1">
                  <Input
                    placeholder="Write a comment..."
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                  />
                </div>
                <Button
                  type="submit"
                  variant="primary"
                  leftIcon={Send}
                  loading={addingComment}
                  disabled={!newComment.trim()}
                >
                  Post
                </Button>
              </form>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDeleteTask}
        loading={deleting}
        variant="danger"
        title="Delete Task?"
        description={`Permanently delete ${task?.taskKey}? Subtasks, comments, and attachments on this task will also be removed.`}
        confirmLabel="Delete Task"
      />
    </>
  );
}
