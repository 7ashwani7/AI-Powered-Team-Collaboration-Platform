import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Cpu,
  ExternalLink,
  ListChecks,
  Plus,
  Save,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Input,
  Select,
  Skeleton,
  Textarea,
  UserAvatar,
} from '../../components/ui/index.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useToast } from '../../hooks/useToast.js';
import { meetingService } from '../../services/meetingService.js';
import { projectService } from '../../services/projectService.js';
import { aiService } from '../../services/aiService.js';

export function MeetingDetailPage() {
  const { meetingId } = useParams();
  const { user } = useAuth();
  const { addToast } = useToast();

  const [meeting, setMeeting] = useState(null);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [notesContent, setNotesContent] = useState('');
  const [transcript, setTranscript] = useState('');
  const [summary, setSummary] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  const [actionTitle, setActionTitle] = useState('');
  const [addingAction, setAddingAction] = useState(false);
  const [convertProjectId, setConvertProjectId] = useState('');
  const [analyzingMeeting, setAnalyzingMeeting] = useState(false);
  const [aiMeetingResult, setAiMeetingResult] = useState(null);

  const loadMeeting = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [meetRes, projRes] = await Promise.all([
        meetingService.getMeeting(meetingId),
        projectService.listProjects({ page: 1, limit: 100 }),
      ]);
      const m = meetRes.data.meeting;
      setMeeting(m);
      setProjects(projRes.data?.projects || []);
      setConvertProjectId(m.projectId || projRes.data?.projects?.[0]?.id || '');
      setNotesContent(m.notes?.content || '');
      setTranscript(m.notes?.transcript || '');
      setSummary(m.notes?.summary || '');
    } catch (err) {
      setError(err.message || 'Unable to load meeting.');
    } finally {
      setLoading(false);
    }
  }, [meetingId]);

  useEffect(() => {
    loadMeeting();
  }, [loadMeeting]);

  const handleSaveNotes = async (event) => {
    event.preventDefault();
    setSavingNotes(true);
    try {
      await meetingService.updateNotes(meetingId, {
        content: notesContent,
        transcript,
        summary,
      });
      addToast({ title: 'Meeting notes saved', variant: 'success' });
    } catch (err) {
      addToast({ title: 'Save failed', message: err.message, variant: 'error' });
    } finally {
      setSavingNotes(false);
    }
  };

  const handleRsvp = async (rsvpStatus) => {
    try {
      await meetingService.updateRsvp(meetingId, { rsvpStatus });
      addToast({ title: `RSVP marked as ${rsvpStatus}`, variant: 'success' });
      loadMeeting();
    } catch (err) {
      addToast({ title: 'RSVP failed', message: err.message, variant: 'error' });
    }
  };

  const handleToggleAgendaItem = async (itemId) => {
    if (!meeting) return;
    const nextAgenda = meeting.agenda.map((item) =>
      item.id === itemId ? { ...item, isCompleted: !item.isCompleted } : item
    );
    try {
      await meetingService.updateMeeting(meetingId, {
        agenda: nextAgenda.map((a) => ({
          topic: a.topic,
          durationMinutes: a.durationMinutes,
          ownerId: a.ownerId,
          isCompleted: a.isCompleted,
        })),
      });
      setMeeting((prev) => ({ ...prev, agenda: nextAgenda }));
    } catch (err) {
      addToast({ title: 'Agenda update failed', message: err.message, variant: 'error' });
    }
  };

  const handleAddActionItem = async (event) => {
    event.preventDefault();
    if (actionTitle.trim().length < 2) return;
    setAddingAction(true);
    try {
      await meetingService.addActionItem(meetingId, { title: actionTitle.trim() });
      setActionTitle('');
      addToast({ title: 'Action item added', variant: 'success' });
      loadMeeting();
    } catch (err) {
      addToast({ title: 'Failed to add action item', message: err.message, variant: 'error' });
    } finally {
      setAddingAction(false);
    }
  };

  const handleConvertActionItem = async (itemId) => {
    if (!meeting.projectId && !convertProjectId) {
      addToast({ title: 'Select a target project first', variant: 'error' });
      return;
    }
    try {
      const res = await meetingService.convertActionItem(meetingId, itemId, {
        projectId: meeting.projectId || convertProjectId,
      });
      addToast({
        title: `Converted to task ${res.data.task.taskKey}`,
        variant: 'success',
      });
      loadMeeting();
    } catch (err) {
      addToast({ title: 'Conversion failed', message: err.message, variant: 'error' });
    }
  };

  const handleAnalyzeMeeting = async () => {
    setAnalyzingMeeting(true);
    try {
      const res = await aiService.analyzeMeeting(meetingId);
      setAiMeetingResult(res.data);
      if (res.data?.insight?.summary) {
        setSummary(res.data.insight.summary);
      }
      addToast({
        title: 'Meeting analyzed',
        message: `${res.data?.recommendations?.length || 0} action recommendation(s) added to approval queue.`,
        variant: 'success',
      });
    } catch (err) {
      addToast({ title: 'AI summarization failed', message: err.message, variant: 'error' });
    } finally {
      setAnalyzingMeeting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !meeting) {
    return (
      <div className="space-y-4">
        <Link to="/meetings">
          <Button variant="outline" size="sm" leftIcon={ArrowLeft}>
            Back to Meetings
          </Button>
        </Link>
        <ErrorBanner title="Meeting unavailable" message={error} onRetry={loadMeeting} />
      </div>
    );
  }

  const isParticipant = meeting.participants?.some((p) => p.userId === user?.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/meetings"
            className="inline-flex items-center gap-1.5 text-xs text-textMuted hover:text-textPrimary mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Meetings</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-2xl font-semibold text-textPrimary">{meeting.title}</h2>
            <Badge variant="info">{meeting.status}</Badge>
            {meeting.project ? (
              <Link to={`/projects/${meeting.project.id}`}>
                <Badge variant="neutral">{meeting.project.key}</Badge>
              </Link>
            ) : null}
          </div>
          <p className="text-xs text-textMuted mt-1 tabular-nums">
            {new Date(meeting.scheduledAt).toLocaleString()} · {meeting.durationMinutes} minutes
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            leftIcon={Cpu}
            loading={analyzingMeeting}
            onClick={handleAnalyzeMeeting}
          >
            AI Summarize &amp; Extract
          </Button>
          {meeting.meetingUrl ? (
            <a href={meeting.meetingUrl} target="_blank" rel="noreferrer">
              <Button variant="outline" size="sm" rightIcon={ExternalLink}>
                Join Link
              </Button>
            </a>
          ) : null}
          {isParticipant ? (
            <>
              <Button variant="outline" size="sm" onClick={() => handleRsvp('accepted')}>
                Accept
              </Button>
              <Button variant="ghost" size="sm" onClick={() => handleRsvp('declined')}>
                Decline
              </Button>
            </>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card title="Meeting Notes, Transcript & Summary">
            <form onSubmit={handleSaveNotes} className="space-y-4">
              <Textarea
                label="Notes"
                rows={6}
                placeholder="Capture discussion highlights and decisions..."
                value={notesContent}
                onChange={(e) => setNotesContent(e.target.value)}
              />
              <Textarea
                label="Transcript (Optional)"
                rows={4}
                placeholder="Paste transcript text for meeting history or AI summarization..."
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
              />
              <Textarea
                label="Summary"
                rows={3}
                placeholder="Executive summary of meeting outcomes..."
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
              />
              <Button type="submit" variant="primary" leftIcon={Save} loading={savingNotes}>
                Save Meeting Notes
              </Button>
              {aiMeetingResult?.recommendations?.length > 0 ? (
                <div className="p-3 rounded-md border border-borderDefault bg-subtle/40 flex items-center justify-between gap-2 text-xs">
                  <span className="text-textSecondary">
                    AI extracted {aiMeetingResult.recommendations.length} follow-up task
                    recommendation(s) awaiting human approval.
                  </span>
                  <Link
                    to="/ai-recommendations"
                    className="font-medium text-accent-text hover:underline shrink-0"
                  >
                    Review Queue
                  </Link>
                </div>
              ) : null}
            </form>
          </Card>

          <Card
            title="Action Items"
            subtitle="Convert agreed action items directly into tracked project tasks"
          >
            <div className="space-y-4">
              <form onSubmit={handleAddActionItem} className="flex gap-2">
                <div className="flex-1">
                  <Input
                    placeholder="Add follow-up action item..."
                    value={actionTitle}
                    onChange={(e) => setActionTitle(e.target.value)}
                  />
                </div>
                <Button type="submit" variant="outline" leftIcon={Plus} loading={addingAction}>
                  Add
                </Button>
              </form>

              {!meeting.projectId && projects.length > 0 ? (
                <Select
                  label="Target Project for Conversion"
                  value={convertProjectId}
                  onChange={(e) => setConvertProjectId(e.target.value)}
                  options={projects.map((p) => ({
                    value: p.id,
                    label: `${p.key} — ${p.name}`,
                  }))}
                />
              ) : null}

              {meeting.actionItems?.length === 0 ? (
                <p className="text-sm text-textMuted">No action items recorded yet.</p>
              ) : (
                <div className="divide-y divide-borderDefault">
                  {meeting.actionItems.map((item) => (
                    <div
                      key={item.id}
                      className="py-2.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2
                          className={[
                            'h-4 w-4 shrink-0',
                            item.status === 'converted' || item.status === 'done'
                              ? 'text-[var(--status-success-text)]'
                              : 'text-textMuted',
                          ].join(' ')}
                        />
                        <span className="text-sm text-textPrimary">{item.title}</span>
                        <Badge variant={item.status === 'converted' ? 'success' : 'neutral'}>
                          {item.status}
                        </Badge>
                      </div>

                      {!item.linkedTaskId ? (
                        <Button
                          variant="outline"
                          size="sm"
                          rightIcon={ArrowUpRight}
                          onClick={() => handleConvertActionItem(item.id)}
                        >
                          Convert to Task
                        </Button>
                      ) : (
                        <Link to="/tasks" className="text-xs font-medium text-accent hover:underline">
                          Linked Task
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title={`Agenda (${meeting.agenda?.length || 0})`}>
            {meeting.agenda?.length === 0 ? (
              <p className="text-sm text-textMuted">No agenda topics defined.</p>
            ) : (
              <div className="space-y-2">
                {meeting.agenda.map((item) => (
                  <label
                    key={item.id}
                    className="flex items-start gap-2.5 p-2 rounded border border-borderDefault bg-subtle/40 text-xs cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={item.isCompleted}
                      onChange={() => handleToggleAgendaItem(item.id)}
                      className="mt-0.5"
                    />
                    <div className="flex-1 min-w-0">
                      <p
                        className={
                          item.isCompleted ? 'line-through text-textMuted' : 'text-textPrimary font-medium'
                        }
                      >
                        {item.topic}
                      </p>
                      <p className="text-textMuted tabular-nums">{item.durationMinutes} min</p>
                    </div>
                  </label>
                ))}
              </div>
            )}
          </Card>

          <Card title={`Participants (${meeting.participants?.length || 0})`}>
            <div className="space-y-2.5">
              {meeting.participants?.map((p) => (
                <div key={p.userId} className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <UserAvatar name={p.name || '?'} size="xs" />
                    <span className="text-textPrimary font-medium truncate">{p.name || p.email}</span>
                  </div>
                  <Badge
                    variant={
                      p.rsvpStatus === 'accepted'
                        ? 'success'
                        : p.rsvpStatus === 'declined'
                          ? 'danger'
                          : 'neutral'
                    }
                  >
                    {p.rsvpStatus}
                  </Badge>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Meeting Status">
            <Select
              aria-label="Meeting lifecycle status"
              value={meeting.status}
              onChange={async (e) => {
                try {
                  await meetingService.updateMeeting(meetingId, { status: e.target.value });
                  loadMeeting();
                } catch (err) {
                  addToast({ title: 'Update failed', message: err.message, variant: 'error' });
                }
              }}
              options={[
                { value: 'scheduled', label: 'Scheduled' },
                { value: 'in_progress', label: 'In Progress' },
                { value: 'completed', label: 'Completed' },
                { value: 'cancelled', label: 'Cancelled' },
              ]}
            />
            <div className="flex items-center gap-1.5 text-xs text-textMuted mt-3">
              <ListChecks className="h-3.5 w-3.5" />
              <span>Organizer: {meeting.organizer?.name || 'Member'}</span>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
