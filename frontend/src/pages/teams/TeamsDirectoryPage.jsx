import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Plus, Search, Users } from 'lucide-react';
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
import { teamService } from '../../services/teamService.js';

export function TeamsDirectoryPage() {
  const { user } = useAuth();
  const { activeWorkspace, canCreateTeam } = useWorkspace();
  const { addToast } = useToast();

  const [teams, setTeams] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 24, total: 0, totalPages: 0 });
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [department, setDepartment] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ name: '', code: '', department: '', description: '' });
  const [formError, setFormError] = useState('');
  const [creating, setCreating] = useState(false);

  const loadTeams = useCallback(async () => {
    if (!activeWorkspace) return;
    setLoading(true);
    setError('');
    try {
      const res = await teamService.listTeams({
        page,
        limit: 24,
        search: debouncedSearch,
        department,
      });
      setTeams(res.data?.teams || []);
      setDepartments(res.data?.departments || []);
      setMeta(res.meta || { page: 1, limit: 24, total: 0, totalPages: 0 });
    } catch (err) {
      setError(err.message || 'Unable to load teams.');
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace, debouncedSearch, department, page]);

  useEffect(() => {
    loadTeams();
  }, [loadTeams]);

  const handleCreateTeam = async (event) => {
    event.preventDefault();
    setFormError('');
    if (form.name.trim().length < 2) {
      setFormError('Team name must be at least 2 characters.');
      return;
    }
    if (!/^[A-Z0-9_-]{2,16}$/.test(form.code.trim().toUpperCase())) {
      setFormError('Team code must be 2–16 uppercase characters (A-Z, 0-9, _, -).');
      return;
    }

    setCreating(true);
    try {
      await teamService.createTeam({
        name: form.name.trim(),
        code: form.code.trim().toUpperCase(),
        department: form.department.trim(),
        description: form.description.trim(),
      });
      setCreateOpen(false);
      setForm({ name: '', code: '', department: '', description: '' });
      addToast({ title: 'Team created', variant: 'success' });
      loadTeams();
    } catch (err) {
      setFormError(err.message || 'Unable to create team.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-textPrimary">Teams Directory</h2>
          <p className="text-sm text-textSecondary mt-1">
            Paginated, searchable team registry inside{' '}
            <span className="font-medium text-textPrimary">{activeWorkspace?.name}</span>{' '}
            <span className="tabular-nums">({meta.total} total)</span>.
          </p>
        </div>

        {canCreateTeam && user?.isEmailVerified ? (
          <Button variant="primary" leftIcon={Plus} onClick={() => setCreateOpen(true)}>
            Create Team
          </Button>
        ) : null}
      </div>

      <Card>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="md:col-span-2">
            <Input
              placeholder="Search teams by name, code, or department..."
              leftIcon={Search}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select
            aria-label="Filter by department"
            value={department}
            onChange={(e) => {
              setDepartment(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Departments</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      {error ? (
        <ErrorBanner title="Failed to load teams" message={error} onRetry={loadTeams} />
      ) : loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : teams.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No teams found"
          description={
            search || department
              ? 'No teams match your current search or department filter.'
              : 'Create your first team to organize projects, members, and activity.'
          }
          actionLabel={canCreateTeam && user?.isEmailVerified ? 'Create Team' : ''}
          onAction={canCreateTeam && user?.isEmailVerified ? () => setCreateOpen(true) : null}
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {teams.map((team) => (
              <Link key={team.id} to={`/teams/${team.id}`} className="block group">
                <Card className="h-full transition-colors group-hover:border-[var(--accent-primary)]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-textMuted">{team.code}</p>
                      <h3 className="text-base font-semibold text-textPrimary truncate mt-0.5">
                        {team.name}
                      </h3>
                    </div>
                    {team.department ? <Badge variant="neutral">{team.department}</Badge> : null}
                  </div>
                  <p className="text-xs text-textSecondary mt-2 line-clamp-2 min-h-[32px]">
                    {team.description || 'No team description provided.'}
                  </p>
                  <div className="flex items-center justify-between mt-4 pt-3 border-t border-borderDefault text-xs text-textMuted">
                    <span className="tabular-nums">
                      {team.memberCount} {team.memberCount === 1 ? 'member' : 'members'}
                    </span>
                    <span className="inline-flex items-center gap-1 text-accent font-medium">
                      View Team <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </Card>
              </Link>
            ))}
          </div>

          {meta.totalPages > 1 ? (
            <div className="flex items-center justify-between pt-2 text-xs text-textSecondary">
              <span className="tabular-nums">
                Showing page {meta.page} of {meta.totalPages} ({meta.total} teams)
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
        title="Create Team"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={creating} onClick={handleCreateTeam}>
              Create Team
            </Button>
          </>
        }
      >
        <form onSubmit={handleCreateTeam} className="space-y-4">
          {formError ? <ErrorBanner title="Validation error" message={formError} /> : null}
          <Input
            label="Team Name"
            required
            placeholder="e.g. Checkout Core"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
          />
          <Input
            label="Team Code"
            required
            placeholder="e.g. CHK_CORE"
            hint="2-16 uppercase characters, digits, _ or -"
            value={form.code}
            onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
          />
          <Input
            label="Department"
            placeholder="e.g. Payments Engineering"
            value={form.department}
            onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))}
          />
          <Textarea
            label="Description"
            rows={3}
            placeholder="Team mission and responsibilities..."
            value={form.description}
            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
          />
        </form>
      </Modal>
    </div>
  );
}
