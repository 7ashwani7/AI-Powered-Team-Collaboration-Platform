import { useCallback, useEffect, useState } from 'react';
import { MailPlus, Search, Trash2, UserPlus, Users } from 'lucide-react';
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
import { useAuth } from '../../hooks/useAuth.js';
import { useDebounce } from '../../hooks/useDebounce.js';
import { useToast } from '../../hooks/useToast.js';
import { useWorkspace } from '../../hooks/useWorkspace.js';
import { workspaceService } from '../../services/workspaceService.js';

export function WorkspaceSettingsPage() {
  const { user } = useAuth();
  const { activeWorkspace, workspaceRole, isOwnerOrAdmin, refreshWorkspaces } = useWorkspace();
  const { addToast } = useToast();

  const [wsName, setWsName] = useState(activeWorkspace?.name || '');
  const [wsDesc, setWsDesc] = useState(activeWorkspace?.description || '');
  const [allowMemberTeamCreation, setAllowMemberTeamCreation] = useState(
    Boolean(activeWorkspace?.settings?.allowMemberTeamCreation ?? true)
  );
  const [overloadThreshold, setOverloadThreshold] = useState(
    String(activeWorkspace?.settings?.overloadTaskThreshold ?? 10)
  );
  const [savingSettings, setSavingSettings] = useState(false);

  const [members, setMembers] = useState([]);
  const [memberMeta, setMemberMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [memberSearch, setMemberSearch] = useState('');
  const debouncedSearch = useDebounce(memberSearch, 250);
  const [memberPage, setMemberPage] = useState(1);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [memberError, setMemberError] = useState('');

  const [invitations, setInvitations] = useState([]);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [inviting, setInviting] = useState(false);

  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    if (!activeWorkspace) return;
    setWsName(activeWorkspace.name || '');
    setWsDesc(activeWorkspace.description || '');
    setAllowMemberTeamCreation(Boolean(activeWorkspace.settings?.allowMemberTeamCreation ?? true));
    setOverloadThreshold(String(activeWorkspace.settings?.overloadTaskThreshold ?? 10));
  }, [activeWorkspace]);

  const loadMembersAndInvites = useCallback(async () => {
    if (!activeWorkspace || workspaceRole === 'guest') {
      setLoadingMembers(false);
      return;
    }
    setLoadingMembers(true);
    setMemberError('');
    try {
      const [membersRes, invitesRes] = await Promise.all([
        workspaceService.listMembers({
          page: memberPage,
          limit: 20,
          search: debouncedSearch,
        }),
        isOwnerOrAdmin ? workspaceService.listInvitations() : Promise.resolve({ data: { invitations: [] } }),
      ]);
      setMembers(membersRes.data?.members || []);
      setMemberMeta(membersRes.meta || { page: 1, totalPages: 1, total: 0 });
      setInvitations(invitesRes.data?.invitations || []);
    } catch (err) {
      setMemberError(err.message || 'Unable to load workspace members.');
    } finally {
      setLoadingMembers(false);
    }
  }, [activeWorkspace, debouncedSearch, isOwnerOrAdmin, memberPage, workspaceRole]);

  useEffect(() => {
    loadMembersAndInvites();
  }, [loadMembersAndInvites]);

  if (!isOwnerOrAdmin) {
    return (
      <EmptyState
        icon={Users}
        title="Administrator access required"
        description="Only workspace owners and administrators can modify workspace settings and member roles."
      />
    );
  }

  const handleSaveSettings = async (event) => {
    event.preventDefault();
    if (wsName.trim().length < 2) {
      addToast({ title: 'Workspace name must be at least 2 characters.', variant: 'error' });
      return;
    }

    setSavingSettings(true);
    try {
      await workspaceService.updateCurrentWorkspace({
        name: wsName.trim(),
        description: wsDesc.trim(),
        settings: {
          allowMemberTeamCreation,
          overloadTaskThreshold: Number(overloadThreshold) || 10,
        },
      });
      await refreshWorkspaces();
      addToast({ title: 'Workspace settings saved', variant: 'success' });
    } catch (err) {
      addToast({ title: 'Failed to save settings', message: err.message, variant: 'error' });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRoleChange = async (userId, nextRole) => {
    try {
      await workspaceService.updateMember(userId, { role: nextRole });
      setMembers((prev) =>
        prev.map((m) => (m.userId === userId ? { ...m, role: nextRole } : m))
      );
      addToast({ title: 'Member role updated', variant: 'success' });
    } catch (err) {
      addToast({ title: 'Role update failed', message: err.message, variant: 'error' });
    }
  };

  const handleRemoveMember = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      await workspaceService.removeMember(removeTarget.userId);
      setRemoveTarget(null);
      addToast({ title: 'Member removed from workspace', variant: 'success' });
      loadMembersAndInvites();
    } catch (err) {
      addToast({ title: 'Unable to remove member', message: err.message, variant: 'error' });
    } finally {
      setRemoving(false);
    }
  };

  const handleInviteSubmit = async (event) => {
    event.preventDefault();
    if (!inviteEmail.trim()) return;
    setInviting(true);
    try {
      await workspaceService.inviteMember({
        email: inviteEmail.trim(),
        role: inviteRole,
      });
      setInviteModalOpen(false);
      setInviteEmail('');
      setInviteRole('member');
      addToast({ title: 'Invitation sent', variant: 'success' });
      loadMembersAndInvites();
    } catch (err) {
      addToast({ title: 'Invitation failed', message: err.message, variant: 'error' });
    } finally {
      setInviting(false);
    }
  };

  const handleRevokeInvite = async (invitationId) => {
    try {
      await workspaceService.revokeInvitation(invitationId);
      setInvitations((prev) => prev.filter((i) => i.id !== invitationId));
      addToast({ title: 'Invitation revoked', variant: 'info' });
    } catch (err) {
      addToast({ title: 'Revoke failed', message: err.message, variant: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-textPrimary">Workspace Settings</h2>
          <p className="text-sm text-textSecondary mt-1">
            Configure organization policies, invite members, and manage RBAC roles for{' '}
            <span className="font-medium text-textPrimary">{activeWorkspace?.name}</span>.
          </p>
        </div>

        <Button
          variant="primary"
          leftIcon={UserPlus}
          onClick={() => setInviteModalOpen(true)}
          disabled={!user?.isEmailVerified}
        >
          Invite Member
        </Button>
      </div>

      <Card title="General & Governance Policies">
        <form onSubmit={handleSaveSettings} className="space-y-4 max-w-2xl">
          <Input
            label="Workspace Name"
            required
            value={wsName}
            onChange={(e) => setWsName(e.target.value)}
          />
          <Textarea
            label="Description"
            rows={2}
            value={wsDesc}
            onChange={(e) => setWsDesc(e.target.value)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="AI Overload Task Threshold"
              type="number"
              min={1}
              max={100}
              value={overloadThreshold}
              onChange={(e) => setOverloadThreshold(e.target.value)}
              hint="Active tasks threshold used by risk detection."
            />
            <div className="flex items-center gap-2.5 pt-6">
              <input
                id="allow-team-create"
                type="checkbox"
                checked={allowMemberTeamCreation}
                onChange={(e) => setAllowMemberTeamCreation(e.target.checked)}
                className="h-4 w-4 rounded border-borderStrong"
              />
              <label htmlFor="allow-team-create" className="text-sm text-textPrimary">
                Allow standard members to create teams
              </label>
            </div>
          </div>
          <Button type="submit" variant="primary" loading={savingSettings}>
            Save Workspace Settings
          </Button>
        </form>
      </Card>

      <Card
        title={`Workspace Members (${memberMeta.total})`}
        actions={
          <div className="w-64">
            <Input
              placeholder="Search name or email..."
              leftIcon={Search}
              value={memberSearch}
              onChange={(e) => {
                setMemberSearch(e.target.value);
                setMemberPage(1);
              }}
            />
          </div>
        }
      >
        {memberError ? (
          <ErrorBanner
            title="Failed to load members"
            message={memberError}
            onRetry={loadMembersAndInvites}
          />
        ) : loadingMembers ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : members.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No workspace members match your query"
            description="Adjust your search filter or invite team members above."
          />
        ) : (
          <div className="space-y-4">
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
                    {m.role === 'owner' && workspaceRole !== 'owner' ? (
                      <Badge variant="info">owner</Badge>
                    ) : (
                      <select
                        aria-label={`Role for ${m.name}`}
                        value={m.role}
                        onChange={(e) => handleRoleChange(m.userId, e.target.value)}
                        className="h-8 rounded-md bg-surface border border-borderStrong px-2 text-xs text-textPrimary"
                      >
                        {workspaceRole === 'owner' ? <option value="owner">owner</option> : null}
                        <option value="admin">admin</option>
                        <option value="member">member</option>
                        <option value="guest">guest</option>
                      </select>
                    )}

                    {m.userId !== user?.id && (m.role !== 'owner' || workspaceRole === 'owner') ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove ${m.name}`}
                        onClick={() => setRemoveTarget(m)}
                      >
                        <Trash2 className="h-4 w-4 text-[var(--status-danger-text)]" />
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            {memberMeta.totalPages > 1 ? (
              <div className="flex items-center justify-between pt-3 border-t border-borderDefault text-xs text-textSecondary">
                <span className="tabular-nums">
                  Page {memberMeta.page} of {memberMeta.totalPages}
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={memberPage <= 1}
                    onClick={() => setMemberPage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={memberPage >= memberMeta.totalPages}
                    onClick={() => setMemberPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </Card>

      <Card title={`Pending Invitations (${invitations.length})`}>
        {invitations.length === 0 ? (
          <p className="text-sm text-textMuted">No pending invitations right now.</p>
        ) : (
          <div className="divide-y divide-borderDefault">
            {invitations.map((inv) => (
              <div key={inv.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-textPrimary">{inv.email}</p>
                  <p className="text-xs text-textMuted">
                    Role: {inv.role} · Expires {new Date(inv.expiresAt).toLocaleDateString()}
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => handleRevokeInvite(inv.id)}>
                  Revoke
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        isOpen={inviteModalOpen}
        onClose={() => setInviteModalOpen(false)}
        title="Invite Workspace Member"
        footer={
          <>
            <Button variant="outline" onClick={() => setInviteModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              leftIcon={MailPlus}
              loading={inviting}
              onClick={handleInviteSubmit}
            >
              Send Invitation
            </Button>
          </>
        }
      >
        <form onSubmit={handleInviteSubmit} className="space-y-4">
          <Input
            label="Email Address"
            type="email"
            required
            placeholder="colleague@company.com"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
          />
          <Select
            label="Workspace Role"
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value)}
            options={[
              { value: 'member', label: 'Member (Standard collaboration)' },
              { value: 'admin', label: 'Admin (Manage teams & settings)' },
              { value: 'guest', label: 'Guest (Explicit shared resources only)' },
            ]}
          />
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={handleRemoveMember}
        loading={removing}
        variant="danger"
        title="Remove workspace member?"
        description={`Remove ${removeTarget?.name} (${removeTarget?.email}) from ${activeWorkspace?.name}? They will also be removed from all teams in this workspace.`}
        confirmLabel="Remove Member"
      />
    </div>
  );
}
