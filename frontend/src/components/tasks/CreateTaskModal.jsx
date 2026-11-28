import { useEffect, useState } from 'react';
import { Button, ErrorBanner, Input, Modal, Select, Textarea } from '../ui/index.js';
import { useToast } from '../../hooks/useToast.js';
import { taskService } from '../../services/taskService.js';

export function CreateTaskModal({
  isOpen,
  onClose,
  projects = [],
  members = [],
  defaultProjectId = '',
  onCreated,
}) {
  const { addToast } = useToast();
  const [form, setForm] = useState({
    projectId: defaultProjectId || projects[0]?.id || '',
    title: '',
    description: '',
    status: 'todo',
    priority: 'medium',
    dueDate: '',
    labelsText: '',
    assignees: [],
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setForm((prev) => ({
        ...prev,
        projectId: defaultProjectId || prev.projectId || projects[0]?.id || '',
      }));
      setError('');
    }
  }, [defaultProjectId, isOpen, projects]);

  const toggleAssignee = (userId) => {
    setForm((prev) => ({
      ...prev,
      assignees: prev.assignees.includes(userId)
        ? prev.assignees.filter((id) => id !== userId)
        : [...prev.assignees, userId],
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    if (!form.projectId) {
      setError('Select a target project.');
      return;
    }
    if (form.title.trim().length < 2) {
      setError('Task title must be at least 2 characters.');
      return;
    }

    const labels = form.labelsText
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    setSubmitting(true);
    try {
      const res = await taskService.createTask({
        projectId: form.projectId,
        title: form.title.trim(),
        description: form.description.trim(),
        status: form.status,
        priority: form.priority,
        assignees: form.assignees,
        labels,
        dueDate: form.dueDate ? new Date(`${form.dueDate}T23:59:59.000Z`).toISOString() : null,
      });
      addToast({ title: `Created ${res.data.task.taskKey}`, variant: 'success' });
      setForm({
        projectId: defaultProjectId || projects[0]?.id || '',
        title: '',
        description: '',
        status: 'todo',
        priority: 'medium',
        dueDate: '',
        labelsText: '',
        assignees: [],
      });
      onCreated?.(res.data.task);
      onClose();
    } catch (err) {
      setError(err.message || 'Unable to create task.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Create Task"
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={submitting} onClick={handleSubmit}>
            Create Task
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? <ErrorBanner title="Validation error" message={error} /> : null}

        {!defaultProjectId ? (
          <Select
            label="Project"
            required
            value={form.projectId}
            onChange={(e) => setForm((p) => ({ ...p, projectId: e.target.value }))}
            options={projects.map((p) => ({
              value: p.id,
              label: `${p.key} — ${p.name}`,
            }))}
          />
        ) : null}

        <Input
          label="Task Title"
          required
          placeholder="e.g. Implement OAuth callback verification"
          value={form.title}
          onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
        />

        <Textarea
          label="Description"
          rows={3}
          placeholder="Acceptance notes, implementation details..."
          value={form.description}
          onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Select
            label="Status"
            value={form.status}
            onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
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
            value={form.priority}
            onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))}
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
            value={form.dueDate}
            onChange={(e) => setForm((p) => ({ ...p, dueDate: e.target.value }))}
          />
        </div>

        <Input
          label="Labels"
          placeholder="api, security, sprint-1 (comma separated)"
          value={form.labelsText}
          onChange={(e) => setForm((p) => ({ ...p, labelsText: e.target.value }))}
        />

        {members.length > 0 ? (
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-textPrimary">Assignees</p>
            <div className="max-h-32 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2.5 rounded-md border border-borderStrong bg-subtle/40">
              {members.map((m) => (
                <label key={m.userId} className="flex items-center gap-2 text-xs text-textPrimary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.assignees.includes(m.userId)}
                    onChange={() => toggleAssignee(m.userId)}
                  />
                  <span className="truncate">{m.name}</span>
                </label>
              ))}
            </div>
          </div>
        ) : null}
      </form>
    </Modal>
  );
}
