import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ShieldCheck, XCircle } from 'lucide-react';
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
} from '../../components/ui/index.js';
import { useToast } from '../../hooks/useToast.js';
import { aiService } from '../../services/aiService.js';
import { projectService } from '../../services/projectService.js';

const STATUS_BADGE = {
  pending: 'warning',
  executed: 'success',
  approved: 'success',
  rejected: 'neutral',
  failed: 'danger',
  expired: 'neutral',
};

export function AIRecommendationsPage() {
  const { addToast } = useToast();

  const [statusFilter, setStatusFilter] = useState('pending');
  const [recommendations, setRecommendations] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewDecision, setReviewDecision] = useState('approve');
  const [confirmed, setConfirmed] = useState(false);
  const [overrideProjectId, setOverrideProjectId] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [recRes, projRes] = await Promise.all([
        aiService.listRecommendations({ status: statusFilter || undefined, limit: 50 }),
        projectService.listProjects({ page: 1, limit: 100 }),
      ]);
      setRecommendations(recRes.data?.recommendations || []);
      setProjects(projRes.data?.projects || []);
    } catch (err) {
      setError(err.message || 'Unable to load AI recommendations');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openReviewModal = (rec, decision) => {
    setReviewTarget(rec);
    setReviewDecision(decision);
    setConfirmed(false);
    setOverrideProjectId(
      rec.proposedPayload?.projectId || projects[0]?.id || ''
    );
    setReviewComment('');
  };

  const handleConfirmReview = async (event) => {
    event.preventDefault();
    if (!reviewTarget) return;
    if (reviewDecision === 'approve' && !confirmed) return;

    setSubmitting(true);
    try {
      await aiService.reviewRecommendation(reviewTarget.id, {
        decision: reviewDecision,
        confirm: reviewDecision === 'approve' ? confirmed : false,
        projectId:
          reviewTarget.actionType === 'create_task' && !reviewTarget.proposedPayload?.projectId
            ? overrideProjectId || null
            : undefined,
        reviewComment: reviewComment.trim(),
      });

      addToast({
        title:
          reviewDecision === 'approve'
            ? 'Recommendation approved and executed'
            : 'Recommendation rejected',
        variant: reviewDecision === 'approve' ? 'success' : 'info',
      });
      setReviewTarget(null);
      loadData();
    } catch (err) {
      addToast({ title: 'Action failed', message: err.message, variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to="/ai-assistant"
            className="inline-flex items-center gap-1.5 text-xs text-textMuted hover:text-textPrimary mb-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to AI Intelligence</span>
          </Link>
          <h1 className="text-xl font-semibold text-textPrimary">AI Recommendation Approval Queue</h1>
          <p className="text-sm text-textSecondary mt-0.5">
            Consequential actions proposed by AI always require explicit human verification and are
            recorded in workspace audit logs.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-borderDefault pb-2">
        {[
          { key: 'pending', label: 'Pending Review' },
          { key: 'executed', label: 'Executed' },
          { key: 'rejected', label: 'Rejected' },
          { key: '', label: 'All' },
        ].map((tab) => (
          <button
            key={tab.key || 'all'}
            type="button"
            onClick={() => setStatusFilter(tab.key)}
            className={[
              'px-3 py-1.5 text-sm font-medium rounded-md border transition-colors',
              statusFilter === tab.key
                ? 'bg-accent-soft text-accent-text border-[var(--accent-primary)]/40'
                : 'bg-surface text-textSecondary border-transparent hover:bg-subtle hover:text-textPrimary',
            ].join(' ')}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error ? <ErrorBanner message={error} onRetry={loadData} /> : null}

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : recommendations.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No recommendations in this queue"
          description="Run Project Health, Blocker Detection, Risk Scan, or Meeting Intelligence to surface suggested next actions."
        />
      ) : (
        <div className="space-y-3">
          {recommendations.map((rec) => (
            <Card key={rec.id}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={STATUS_BADGE[rec.status] || 'neutral'}>{rec.status}</Badge>
                    <Badge variant="info">{rec.actionType.replace(/_/g, ' ')}</Badge>
                    <span className="text-sm font-semibold text-textPrimary">{rec.title}</span>
                  </div>
                  <p className="text-sm text-textSecondary">{rec.rationale}</p>
                  <div className="text-xs text-textMuted flex flex-wrap items-center gap-3">
                    <span>Proposed on {new Date(rec.createdAt).toLocaleString()}</span>
                    {rec.reviewedAt ? (
                      <span>
                        Reviewed by {rec.reviewedBy?.name || 'Member'} on{' '}
                        {new Date(rec.reviewedAt).toLocaleString()}
                      </span>
                    ) : null}
                    {rec.reviewComment ? <span>Note: {rec.reviewComment}</span> : null}
                    {rec.executionError ? (
                      <span className="text-[var(--status-danger-text)]">{rec.executionError}</span>
                    ) : null}
                  </div>
                </div>

                {rec.status === 'pending' ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={XCircle}
                      onClick={() => openReviewModal(rec, 'reject')}
                    >
                      Reject
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={CheckCircle2}
                      onClick={() => openReviewModal(rec, 'approve')}
                    >
                      Approve &amp; Execute
                    </Button>
                  </div>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        isOpen={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={
          reviewDecision === 'approve'
            ? 'Confirm AI Action Execution'
            : 'Reject AI Recommendation'
        }
      >
        {reviewTarget ? (
          <form onSubmit={handleConfirmReview} className="space-y-4">
            <div className="p-3 rounded-md border border-borderDefault bg-subtle/40 text-sm space-y-1">
              <p className="font-semibold text-textPrimary">{reviewTarget.title}</p>
              <p className="text-xs text-textSecondary">{reviewTarget.rationale}</p>
            </div>

            {reviewDecision === 'approve' &&
            reviewTarget.actionType === 'create_task' &&
            !reviewTarget.proposedPayload?.projectId ? (
              <Select
                label="Target Project"
                value={overrideProjectId}
                onChange={(e) => setOverrideProjectId(e.target.value)}
                options={projects.map((p) => ({ value: p.id, label: `${p.key} · ${p.name}` }))}
              />
            ) : null}

            <Input
              label="Audit Comment (Optional)"
              placeholder="Reason or note for workspace audit trail..."
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
            />

            {reviewDecision === 'approve' ? (
              <label className="flex items-start gap-2.5 p-3 rounded-md border border-borderDefault cursor-pointer text-xs text-textPrimary">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-borderDefault accent-[var(--accent-primary)]"
                />
                <span>
                  I confirm applying this AI-proposed change to live workspace records under my user
                  permissions.
                </span>
              </label>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setReviewTarget(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant={reviewDecision === 'approve' ? 'primary' : 'danger'}
                disabled={reviewDecision === 'approve' && !confirmed}
                loading={submitting}
              >
                {reviewDecision === 'approve' ? 'Execute Approved Action' : 'Confirm Rejection'}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
