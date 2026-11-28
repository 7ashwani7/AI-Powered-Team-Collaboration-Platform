import { useState } from 'react';
import { Building2, Check, ChevronsUpDown, Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, Input, Modal } from '../ui/index.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useToast } from '../../hooks/useToast.js';
import { useWorkspace } from '../../hooks/useWorkspace.js';

export function WorkspaceSwitcher() {
  const { workspaces, activeWorkspace, switchWorkspace, createWorkspace } = useWorkspace();
  const { user } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);

  if (!activeWorkspace) {
    return (
      <Button
        variant="outline"
        size="sm"
        leftIcon={Plus}
        className="w-full"
        onClick={() => navigate('/onboarding/workspace')}
      >
        Create Workspace
      </Button>
    );
  }

  const handleSelectWorkspace = async (wsId) => {
    setMenuOpen(false);
    if (wsId === activeWorkspace.id) return;
    try {
      const switched = await switchWorkspace(wsId);
      addToast({
        title: 'Switched workspace',
        message: `Active workspace: ${switched.name}`,
        variant: 'info',
      });
    } catch (err) {
      addToast({ title: 'Unable to switch workspace', message: err.message, variant: 'error' });
    }
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    if (name.trim().length < 2) return;
    setCreating(true);
    try {
      const created = await createWorkspace({ name: name.trim(), description: description.trim() });
      setCreateOpen(false);
      setName('');
      setDescription('');
      addToast({
        title: 'Workspace created',
        message: `Switched to "${created.name}".`,
        variant: 'success',
      });
    } catch (err) {
      addToast({ title: 'Create workspace failed', message: err.message, variant: 'error' });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-expanded={menuOpen}
        aria-label="Switch workspace"
        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border border-borderDefault bg-subtle hover:bg-hover transition-colors text-left"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Building2 className="h-4 w-4 text-textMuted shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-textPrimary truncate">
              {activeWorkspace.name}
            </p>
            <p className="text-[11px] text-textMuted capitalize truncate">
              {activeWorkspace.role}
            </p>
          </div>
        </div>
        <ChevronsUpDown className="h-3.5 w-3.5 text-textMuted shrink-0" />
      </button>

      {menuOpen ? (
        <div className="absolute left-0 right-0 mt-1.5 z-40 rounded-md border border-borderDefault bg-elevated shadow-lg p-1.5 space-y-1">
          <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-textMuted">
            Workspaces ({workspaces.length})
          </p>
          <div className="max-h-56 overflow-y-auto space-y-0.5">
            {workspaces.map((ws) => {
              const isCurrent = ws.id === activeWorkspace.id;
              return (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => handleSelectWorkspace(ws.id)}
                  className={[
                    'w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded text-xs transition-colors text-left',
                    isCurrent
                      ? 'bg-accent-soft text-accent-text font-medium'
                      : 'text-textPrimary hover:bg-subtle',
                  ].join(' ')}
                >
                  <span className="truncate">{ws.name}</span>
                  <span className="flex items-center gap-1 shrink-0">
                    <Badge variant="neutral">{ws.role}</Badge>
                    {isCurrent ? <Check className="h-3.5 w-3.5" /> : null}
                  </span>
                </button>
              );
            })}
          </div>

          {user?.isEmailVerified ? (
            <div className="pt-1 border-t border-borderDefault">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setCreateOpen(true);
                }}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs font-medium text-accent hover:bg-subtle"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create Workspace</span>
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Workspace"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={creating}
              disabled={name.trim().length < 2}
              onClick={handleCreate}
            >
              Create Workspace
            </Button>
          </>
        }
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <Input
            label="Workspace Name"
            required
            placeholder="e.g. Acme Engineering"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Input
            label="Description"
            placeholder="Optional summary of this organization workspace"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </form>
      </Modal>
    </div>
  );
}
