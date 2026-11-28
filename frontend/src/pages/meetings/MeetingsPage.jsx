import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, CalendarClock, Plus, Search, Users } from 'lucide-react';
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
import { useDebounce } from '../../hooks/useDebounce.js';
import { useToast } from '../../hooks/useToast.js';
import { useWorkspace } from '../../hooks/useWorkspace.js';
import { meetingService } from '../../services/meetingService.js';
import { projectService } from '../../services/projectService.js';
import { teamService } from '../../services/teamService.js';
import { workspaceService } from '../../services/workspaceService.js';

const STATUS_VARIANTS = {
  scheduled: 'info',
  in_progress: 'warning',
  completed: 'success',
  cancelled: 'neutral',
};

export function MeetingsPage() {
  const { activeWorkspace, workspaceRole } = useWorkspace();
  const { addToast } = useToast();

  const [timeframe, setTimeframe] = useState('upcoming');
  const [meetings, setMeetings] = useState([]);
  const [projects, setProjects] = useState([]);
  const [teams, setTeams] = useState([]);
  const [members, setMembers] = useState([]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [projectFilter, setProjectFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    title: '',
    description: '',
    scheduledAtLocal: '',
    durationMinutes: '30',
    meetingUrl: '',
    projectId: '',
    teamId: '',
    agendaText: '',
    participantIds: [],
  });

  const loadMeetings = useCallback(async () => {
    if (!activeWorkspace) return;
    setLoading(true);
    setError('');
    try {
      const [meetRes, projRes, teamRes, memRes] = await Promise.all([
        meetingService.listMeetings({
          timeframe,
          projectId: projectFilter,
          search: debouncedSearch,
        }),
        projectService.listProjects({ page: 1, limit: 100 }),
        teamService.listTeams({ page: 1, limit: 100 }),
        workspaceRole !== 'guest'
          ? workspaceService.listMembers({ page: 1, limit: 100 })
          : Promise.resolve({ data: { members: [] } }),
      ]);
      setMeetings(meetRes.data?.meetings || []);
      setProjects(projRes.data?.projects || []);
      setTeams(teamRes.data?.teams || []);
      setMembers(memRes.data?.members || []);
    } catch (err) {
      setError(err.message || 'Unable to load meetings.');
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace, debouncedSearch, projectFilter, timeframe, workspaceRole]);

  useEffect(() => {
    loadMeetings();
  }, [loadMeetings]);

  const handleCreate = async (event) => {
    event.preventDefault();
    setFormError('');
    if (form.title.trim().length < 2) {
      setFormError('Meeting title must be at least 2 characters.');
      return;
    }
    if (!form.scheduledAtLocal) {
      setFormError('Choose a scheduled date and time.');
      return;
    }

    const agenda = form.agendaText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((topic) => ({ topic, durationMinutes: 10 }));

    setCreating(true);
    try {
      await meetingService.createMeeting({
        title: form.title.trim(),
        description: form.description.trim(),
        scheduledAt: new Date(form.scheduledAtLocal).toISOString(),
        durationMinutes: Number(form.durationMinutes) || 30,
        meetingUrl: form.meetingUrl.trim(),
        projectId: form.projectId || null,
        teamId: form.teamId || null,
        participantIds: form.participantIds,
        agenda,
      });
      setCreateOpen(false);
      setForm({
        title: '',
        description: '',
        scheduledAtLocal: '',
        durationMinutes: '30',
        meetingUrl: '',
        projectId: '',
        teamId: '',
        agendaText: '',
        participantIds: [],
      });
      addToast({ title: 'Meeting scheduled', variant: 'success' });
      loadMeetings();
    } catch (err) {
      setFormError(err.message || 'Unable to schedule meeting.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-textPrimary">Meetings</h2>
          <p className="text-sm text-textSecondary mt-1">
            Schedule team syncs, manage agendas, capture notes, and turn action items into tasks.
          </p>
        </div>

        {workspaceRole !== 'guest' ? (
          <Button variant="primary" leftIcon={Plus} onClick={() => setCreateOpen(true)}>
            Schedule Meeting
          </Button>
        ) : null}
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-md border border-borderDefault bg-subtle p-0.5 gap-0.5">
            {[
              { key: 'upcoming', label: 'Upcoming' },
              { key: 'history', label: 'History' },
              { key: '', label: 'All Meetings' },
            ].map((tab) => (
              <button
                key={tab.label}
                type="button"
                onClick={() => setTimeframe(tab.key)}
                className={[
                  'px-3 h-8 text-xs font-medium rounded transition-colors',
                  timeframe === tab.key
                    ? 'bg-surface text-textPrimary shadow-sm border border-borderDefault'
                    : 'text-textMuted hover:text-textPrimary',
                ].join(' ')}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-3 flex-1 justify-end">
            <div className="w-full sm:w-56">
              <Input
                placeholder="Search meetings..."
                leftIcon={Search}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="w-full sm:w-56">
              <Select
                aria-label="Filter meetings by project"
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
              >
                <option value="">All Projects</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.key} — {p.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </div>
      </Card>

      {error ? (
        <ErrorBanner title="Failed to load meetings" message={error} onRetry={loadMeetings} />
      ) : loading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : meetings.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No meetings scheduled"
          description="Schedule a meeting to organize agendas, notes, and trackable action items."
          actionLabel={workspaceRole !== 'guest' ? 'Schedule Meeting' : ''}
          onAction={workspaceRole !== 'guest' ? () => setCreateOpen(true) : null}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {meetings.map((meeting) => (
            <Link key={meeting.id} to={`/meetings/${meeting.id}`} className="block group">
              <Card className="h-full transition-colors group-hover:border-[var(--accent-primary)]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-textPrimary truncate">
                      {meeting.title}
                    </h3>
                    <p className="text-xs text-textMuted mt-0.5 tabular-nums">
                      {new Date(meeting.scheduledAt).toLocaleString()} · {meeting.durationMinutes}m
                    </p>
                  </div>
                  <Badge variant={STATUS_VARIANTS[meeting.status] || 'neutral'}>
                    {meeting.status}
                  </Badge>
                </div>

                {meeting.description ? (
                  <p className="text-xs text-textSecondary mt-2 line-clamp-2">
                    {meeting.description}
                  </p>
                ) : null}

                <div className="flex items-center justify-between mt-4 pt-3 border-t border-borderDefault text-xs text-textMuted">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {meeting.participants?.length || 0}
                    </span>
                    {meeting.project ? <Badge variant="neutral">{meeting.project.key}</Badge> : null}
                  </div>
                  <span className="inline-flex items-center gap-1 text-accent font-medium">
                    Open Notes <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}

      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Schedule Meeting"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={creating} onClick={handleCreate}>
              Schedule Meeting
            </Button>
          </>
        }
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError ? <ErrorBanner title="Validation error" message={formError} /> : null}
          <Input
            label="Meeting Title"
            required
            placeholder="e.g. Architecture Review"
            value={form.title}
            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Date & Time"
              type="datetime-local"
              required
              value={form.scheduledAtLocal}
              onChange={(e) => setForm((p) => ({ ...p, scheduledAtLocal: e.target.value }))}
            />
            <Input
              label="Duration (minutes)"
              type="number"
              min={5}
              max={480}
              value={form.durationMinutes}
              onChange={(e) => setForm((p) => ({ ...p, durationMinutes: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Project (Optional)"
              value={form.projectId}
              onChange={(e) => setForm((p) => ({ ...p, projectId: e.target.value }))}
            >
              <option value="">None</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.key} — {p.name}
                </option>
              ))}
            </Select>
            <Select
              label="Team (Optional)"
              value={form.teamId}
              onChange={(e) => setForm((p) => ({ ...p, teamId: e.target.value }))}
            >
              <option value="">None</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </div>
          <Input
            label="External Meeting Link (Optional)"
            placeholder="https://meet.example.com/room"
            value={form.meetingUrl}
            onChange={(e) => setForm((p) => ({ ...p, meetingUrl: e.target.value }))}
          />
          <Textarea
            label="Agenda Topics (one per line)"
            rows={3}
            placeholder="Review open blockers&#10;Finalize API endpoints"
            value={form.agendaText}
            onChange={(e) => setForm((p) => ({ ...p, agendaText: e.target.value }))}
          />
          {members.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-sm font-medium text-textPrimary">Invite Participants</p>
              <div className="max-h-28 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2.5 rounded-md border border-borderStrong bg-subtle/40">
                {members.map((m) => (
                  <label key={m.userId} className="flex items-center gap-2 text-xs text-textPrimary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.participantIds.includes(m.userId)}
                      onChange={() =>
                        setForm((prev) => ({
                          ...prev,
                          participantIds: prev.participantIds.includes(m.userId)
                            ? prev.participantIds.filter((id) => id !== m.userId)
                            : [...prev.participantIds, m.userId],
                        }))
                      }
                    />
                    <span className="truncate">{m.name}</span>
                  </label>
                ))}
              </div>
            </div>
          ) : null}
        </form>
      </Modal>
    </div>
  );
}
