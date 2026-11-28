import { useCallback, useEffect, useState } from 'react';
import { Activity, ArrowLeft, Edit3, Trash2, UserPlus, Users } from 'lucide-react';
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
  UserAvatar,
} from '../../components/ui/index.js';
import { useToast } from '../../hooks/useToast.js';
import { useWorkspace } from '../../hooks/useWorkspace.js';
import { teamService } from '../../services/teamService.js';
import { workspaceService } from '../../services/workspaceService.js';

export function TeamDetailPage() {
  const { teamId } = useParams();
  const { canManageTeam } = useWorkspace();
  const { addToast } = useToast();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ name: '', department: '', description: '' });
  const [savingEdit, setSavingEdit] = useState(false);

  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [wsMembers, setWsMembers] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [selectedRole, setSelectedRole] = useState('team_member');
  const [addingMember, setAddingMember] = useState(false);

  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await teamService.getTeamOverview(teamId);
      setData(res.data);
      setEditForm({
        name: res.data.team.name,
        department: res.data.team.department || '',
        description: res.data.team.description || '',
      });
    } catch (err) {
      setError(err.message || 'Unable to load team overview.');
    } finally {
      setLoading(false);
    }
  }, [teamId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const canManage = canManageTeam(teamId);

  const openAddMemberModal = async () => {
    setAddMemberOpen(true);
    try {
      const res = await workspaceService.listMembers({ page: 1, limit: 100 });
      const existingIds = new Set((data?.members || []).map((m) => m.userId));
      const available = (res.data?.members || []).filter((m) => !existingIds.has(m.userId));
      setWsMembers(available);
      setSelectedUserId(available[0]?.userId || '');
    } catch (err) {
      addToast({ title: 'Unable to fetch workspace directory', message: err.message, variant: 'error' });
    }
  };

  const handleSaveEdit = async (event) => {
    event.preventDefault();
    setSavingEdit(true);
    try {
      await teamService.updateTeam(teamId, {
        name: editForm.name.trim(),
        department: editForm.department.trim(),
        description: editForm.description.trim(),
      });
      setEditOpen(false);
      addToast({ title: 'Team updated', variant: 'success' });
      loadOverview();
    } catch (err) {
      addToast({ title: 'Update failed', message: err.message, variant: 'error' });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleAddMember = async (event) => {
    event.preventDefault();
    if (!selectedUserId) return;
    setAddingMember(true);
    try {
      await teamService.addMember(teamId, { userId: selectedUserId, role: selectedRole });
      setAddMemberOpen(false);
      addToast({ title: 'Member added to team', variant: 'success' });
      loadOverview();
    } catch (err) {
      addToast({ title: 'Unable to add member', message: err.message, variant: 'error' });
    } finally {
      setAddingMember(false);
    }
  };

  const handleRoleUpdate = async (userId, nextRole) => {
    try {
      await teamService.updateMemberRole(teamId, userId, nextRole);
      setData((prev) => ({
        ...prev,
        members: prev.members.map((m) => (m.userId === userId ? { ...m, role: nextRole } : m)),
      }));
      addToast({ title: 'Team role updated', variant: 'success' });
    } catch (err) {
      addToast({ title: 'Unable to update team role', message: err.message, variant: 'error' });
    }
  };

  const handleRemoveMember = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      await teamService.removeMember(teamId, removeTarget.userId);
      setRemoveTarget(null);
      addToast({ title: 'Removed from team', variant: 'success' });
      loadOverview();
    } catch (err) {
      addToast({ title: 'Unable to remove member', message: err.message, variant: 'error' });
    } finally {
      setRemoving(false);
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
        <Link to="/teams">
          <Button variant="outline" size="sm" leftIcon={ArrowLeft}>
            Back to Teams
          </Button>
        </Link>
        <ErrorBanner title="Team unavailable" message={error} onRetry={loadOverview} />
      </div>
    );
  }

  const { team, members, activity } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to="/teams"
            className="inline-flex items-center gap-1.5 text-xs text-textMuted hover:text-textPrimary mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Teams Directory</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-2xl font-semibold text-textPrimary">{team.name}</h2>
            <Badge variant="neutral">{team.code}</Badge>
            {team.department ? <Badge variant="info">{team.department}</Badge> : null}
          </div>
          <p className="text-sm text-textSecondary mt-1">
            {team.description || 'No description provided for this team.'}
          </p>
        </div>

        {canManage ? (
          <div className="flex items-center gap-2">
            <Button variant="outline" leftIcon={Edit3} onClick={() => setEditOpen(true)}>
              Edit Team
            </Button>
            <Button variant="primary" leftIcon={UserPlus} onClick={openAddMemberModal}>
              Add Member
            </Button>
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <Card title={`Team Roster (${members.length})`}>
            {members.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No members assigned yet"
                description="Assign workspace members to collaborate on projects under this team."
              />
            ) : (
              <div className="divide-y divide-borderDefault">
                {members.map((m) => (
                  <div
                    key={m.userId}
                    className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar name={m.name} avatarUrl={m.avatarUrl} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-textPrimary truncate">{m.name}</p>
                        <p className="text-xs text-textMuted truncate">{m.email}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {canManage ? (
                        <select
                          aria-label={`Team role for ${m.name}`}
                          value={m.role}
                          onChange={(e) => handleRoleUpdate(m.userId, e.target.value)}
                          className="h-8 rounded-md bg-surface border border-borderStrong px-2 text-xs text-textPrimary"
                        >
                          <option value="team_lead">team_lead</option>
                          <option value="team_member">team_member</option>
                          <option value="team_observer">team_observer</option>
                        </select>
                      ) : (
                        <Badge variant="neutral">{m.role}</Badge>
                      )}

                      {canManage ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Remove ${m.name} from team`}
                          onClick={() => setRemoveTarget(m)}
                        >
                          <Trash2 className="h-4 w-4 text-[var(--status-danger-text)]" />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div>
          <Card title="Team Activity">
            {activity.length === 0 ? (
              <p className="text-sm text-textMuted">No recorded team activity yet.</p>
            ) : (
              <ul className="space-y-3">
                {activity.map((item) => (
                  <li key={item.id} className="flex items-start gap-2.5 text-xs">
                    <Activity className="h-3.5 w-3.5 text-textMuted mt-0.5 shrink-0" />
                    <div>
                      <p className="text-textPrimary">{item.summary}</p>
                      <p className="text-textMuted mt-0.5">
                        {new Date(item.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <Modal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Team Details"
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
            label="Team Name"
            required
            value={editForm.name}
            onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))}
          />
          <Input
            label="Department"
            value={editForm.department}
            onChange={(e) => setEditForm((p) => ({ ...p, department: e.target.value }))}
          />
          <Textarea
            label="Description"
            rows={3}
            value={editForm.description}
            onChange={(e) => setEditForm((p) => ({ ...p, description: e.target.value }))}
          />
        </form>
      </Modal>

      <Modal
        isOpen={addMemberOpen}
        onClose={() => setAddMemberOpen(false)}
        title="Add Member to Team"
        footer={
          <>
            <Button variant="outline" onClick={() => setAddMemberOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={addingMember}
              disabled={!selectedUserId}
              onClick={handleAddMember}
            >
              Add Member
            </Button>
          </>
        }
      >
        <form onSubmit={handleAddMember} className="space-y-4">
          {wsMembers.length === 0 ? (
            <p className="text-sm text-textSecondary">
              All active workspace members are already on this team. Invite new users from Workspace
              Settings first.
            </p>
          ) : (
            <>
              <Select
                label="Workspace Member"
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                options={wsMembers.map((m) => ({
                  value: m.userId,
                  label: `${m.name} (${m.email})`,
                }))}
              />
              <Select
                label="Team Role"
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value)}
                options={[
                  { value: 'team_member', label: 'Team Member' },
                  { value: 'team_lead', label: 'Team Lead' },
                  { value: 'team_observer', label: 'Team Observer (Read-only)' },
                ]}
              />
            </>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={handleRemoveMember}
        loading={removing}
        variant="danger"
        title="Remove member from team?"
        description={`Remove ${removeTarget?.name} from ${team.name}? They will remain in the workspace.`}
        confirmLabel="Remove from Team"
      />
    </div>
  );
}
