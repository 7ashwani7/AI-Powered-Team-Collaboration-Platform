import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Cpu,
  Send,
  ShieldAlert,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Select,
  Skeleton,
  Textarea,
} from '../../components/ui/index.js';
import { useToast } from '../../hooks/useToast.js';
import { aiService } from '../../services/aiService.js';
import { projectService } from '../../services/projectService.js';

const HEALTH_VARIANT = {
  healthy: 'success',
  at_risk: 'warning',
  critical: 'danger',
  informational: 'info',
};

const SEVERITY_VARIANT = {
  low: 'neutral',
  medium: 'info',
  high: 'warning',
  critical: 'danger',
};

export function AIAssistantPage() {
  const { addToast } = useToast();

  const [status, setStatus] = useState(null);
  const [insights, setInsights] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [question, setQuestion] = useState('');
  const [projectId, setProjectId] = useState('');
  const [asking, setAsking] = useState(false);
  const [runningDiagnostic, setRunningDiagnostic] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [statusRes, insightsRes, projRes] = await Promise.all([
        aiService.getStatus(),
        aiService.listInsights({ limit: 20 }),
        projectService.listProjects({ page: 1, limit: 100 }),
      ]);
      setStatus(statusRes.data);
      setInsights(insightsRes.data?.insights || []);
      setProjects(projRes.data?.projects || []);
    } catch (err) {
      setError(err.message || 'Unable to load workspace intelligence');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAsk = async (event) => {
    event.preventDefault();
    if (!question.trim()) return;
    setAsking(true);
    try {
      const res = await aiService.askAssistant({
        question: question.trim(),
        projectId: projectId || null,
      });
      setQuestion('');
      const created = res.data?.insight;
      if (created) {
        setInsights((prev) => [created, ...prev]);
      }
      addToast({ title: 'Workspace analysis complete', variant: 'success' });
      aiService.getStatus().then((s) => setStatus(s.data)).catch(() => {});
    } catch (err) {
      addToast({ title: 'Assistant query failed', message: err.message, variant: 'error' });
    } finally {
      setAsking(false);
    }
  };

  const handleRunDiagnostic = async (kind) => {
    setRunningDiagnostic(kind);
    try {
      const res =
        kind === 'blockers'
          ? await aiService.detectBlockers({ projectId: projectId || null })
          : await aiService.detectRisks();

      const { insight, recommendations } = res.data || {};
      if (insight) {
        setInsights((prev) => [insight, ...prev]);
      }
      addToast({
        title: kind === 'blockers' ? 'Blocker scan finished' : 'Risk scan finished',
        message:
          recommendations?.length > 0
            ? `Generated ${recommendations.length} recommendation(s) awaiting approval.`
            : 'Diagnostic saved to insights history.',
        variant: 'info',
      });
      aiService.getStatus().then((s) => setStatus(s.data)).catch(() => {});
    } catch (err) {
      addToast({ title: 'Diagnostic failed', message: err.message, variant: 'error' });
    } finally {
      setRunningDiagnostic('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-textPrimary">Workspace AI Intelligence</h1>
          <p className="text-sm text-textSecondary mt-0.5">
            Query authorized project state, detect dependency blockers, and surface delivery risks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            leftIcon={AlertTriangle}
            loading={runningDiagnostic === 'blockers'}
            onClick={() => handleRunDiagnostic('blockers')}
          >
            Detect Blockers
          </Button>
          <Button
            variant="outline"
            leftIcon={ShieldAlert}
            loading={runningDiagnostic === 'risks'}
            onClick={() => handleRunDiagnostic('risks')}
          >
            Scan Workspace Risks
          </Button>
          <Link to="/ai-recommendations">
            <Button variant="primary" rightIcon={ArrowRight}>
              Approval Queue
            </Button>
          </Link>
        </div>
      </div>

      {status ? (
        <Card className="bg-subtle/40">
          <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5 font-medium text-textPrimary">
                <Cpu className="h-4 w-4 text-accent-text" />
                <span>
                  Engine:{' '}
                  {status.configured
                    ? `${status.provider.toUpperCase()} (${status.model})`
                    : 'Deterministic Analyzer (LLM Provider Unconfigured)'}
                </span>
              </div>
              <Badge variant={status.configured ? 'success' : 'neutral'}>
                {status.configured ? 'Live LLM Active' : 'Fallback Mode Ready'}
              </Badge>
              <Badge variant="info">Human Confirmation Required</Badge>
            </div>
            <div className="text-textMuted tabular-nums">
              Daily Quota: {status.usage?.usedTokens || 0} / {status.dailyTokenLimit} tokens
            </div>
          </div>
        </Card>
      ) : null}

      <Card
        title="Ask Workspace Assistant"
        subtitle="Responses are strictly scoped to projects, tasks, teams, and documents you are authorized to access."
      >
        <form onSubmit={handleAsk} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <Textarea
                label="Question"
                rows={3}
                placeholder="Example: Which tasks are blocked or overdue in our release projects right now?"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
            </div>
            <div>
              <Select
                label="Project Scope (Optional)"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                options={[
                  { value: '', label: 'Entire Authorized Workspace' },
                  ...projects.map((p) => ({ value: p.id, label: `${p.key} · ${p.name}` })),
                ]}
              />
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="submit" variant="primary" leftIcon={Send} loading={asking}>
              Analyze Workspace
            </Button>
          </div>
        </form>
      </Card>

      {error ? <ErrorBanner message={error} onRetry={loadData} /> : null}

      <div className="space-y-3">
        <h2 className="text-base font-semibold text-textPrimary flex items-center gap-2">
          <Activity className="h-4 w-4 text-accent-text" />
          Recent AI Insights &amp; Diagnostics
        </h2>

        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
        ) : insights.length === 0 ? (
          <EmptyState
            icon={Cpu}
            title="No intelligence reports generated yet"
            description="Ask a workspace question above or run a blocker/risk scan to analyze live project health."
          />
        ) : (
          <div className="space-y-4">
            {insights.map((item) => (
              <Card key={item.id}>
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={HEALTH_VARIANT[item.healthStatus] || 'neutral'}>
                        {item.healthStatus.replace('_', ' ')}
                      </Badge>
                      <Badge variant="neutral">{item.insightType.replace(/_/g, ' ')}</Badge>
                      {item.providerMeta?.isFallback ? (
                        <Badge variant="neutral">Deterministic Data Analysis</Badge>
                      ) : (
                        <Badge variant="info">{item.providerMeta?.provider || 'LLM'}</Badge>
                      )}
                    </div>
                    <span className="text-xs text-textMuted tabular-nums">
                      {new Date(item.createdAt).toLocaleString()}
                    </span>
                  </div>

                  <p className="text-sm text-textPrimary leading-relaxed">{item.summary}</p>

                  {item.findings?.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2 border-t border-borderDefault">
                      {item.findings.map((finding, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded-md border border-borderDefault bg-subtle/40 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-textPrimary">{finding.title}</span>
                            <Badge variant={SEVERITY_VARIANT[finding.severity] || 'neutral'}>
                              {finding.severity}
                            </Badge>
                          </div>
                          <p className="text-textSecondary">{finding.explanation}</p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
