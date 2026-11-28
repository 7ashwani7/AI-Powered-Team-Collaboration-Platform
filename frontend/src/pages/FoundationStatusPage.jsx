import { useCallback, useEffect, useState } from 'react';
import { Activity, Database, RefreshCw, Server, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, ErrorBanner, Skeleton } from '../components/ui/index.js';
import { systemService } from '../services/apiClient.js';

/**
 * Queries real backend liveness and database readiness endpoints without fabricating metrics.
 */
export function FoundationStatusPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [health, setHealth] = useState(null);
  const [readiness, setReadiness] = useState(null);

  const loadStatus = useCallback(async (signal) => {
    setLoading(true);
    setError(null);
    try {
      const [healthRes, readyRes] = await Promise.all([
        systemService.getHealth(signal),
        systemService.getReadiness(signal).catch((err) => {
          // /ready legitimately returns HTTP 503 with JSON payload when DB is disconnected
          if (err.status === 503) {
            return {
              data: {
                status: 'degraded',
                database: { connected: false, status: 'disconnected' },
                aiProvider: 'disabled',
              },
            };
          }
          throw err;
        }),
      ]);

      setHealth(healthRes?.data || null);
      setReadiness(readyRes?.data || null);
    } catch (err) {
      if (err.name === 'AbortError') return;
      setError(err.message || 'Unable to reach backend API server.');
      setHealth(null);
      setReadiness(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadStatus(controller.signal);
    return () => controller.abort();
  }, [loadStatus]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-textPrimary">Platform Foundation Status</h2>
          <p className="text-sm text-textSecondary mt-1">
            Live connectivity and readiness telemetry retrieved directly from the backend API.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/design-system">
            <Button variant="outline">Inspect UI Components</Button>
          </Link>
          <Button
            variant="primary"
            leftIcon={RefreshCw}
            loading={loading}
            onClick={() => loadStatus()}
          >
            Refresh Status
          </Button>
        </div>
      </div>

      {error ? (
        <ErrorBanner
          title="Backend API unreachable"
          message={error}
          onRetry={() => loadStatus()}
        />
      ) : null}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card title="Backend API Server">
          {loading ? (
            <div className="space-y-2">
              <Skeleton className="h-6 w-28" />
              <Skeleton className="h-4 w-44" />
            </div>
          ) : health ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm text-textSecondary">
                  <Server className="h-4 w-4 text-textMuted" />
                  Liveness
                </span>
                <Badge variant="success">Operational</Badge>
              </div>
              <div className="text-xs text-textMuted space-y-1 font-mono tabular-nums">
                <p>Environment: {health.environment}</p>
                <p>Uptime: {health.uptimeSeconds}s</p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-textMuted">Unavailable while API server is offline.</p>
          )}
        </Card>

        <Card title="MongoDB Connection">
          {loading ? (
            <div className="space-y-2">
              <Skeleton className="h-6 w-28" />
              <Skeleton className="h-4 w-40" />
            </div>
          ) : readiness ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm text-textSecondary">
                  <Database className="h-4 w-4 text-textMuted" />
                  Database State
                </span>
                <Badge variant={readiness.database?.connected ? 'success' : 'warning'}>
                  {readiness.database?.status || 'unknown'}
                </Badge>
              </div>
              <p className="text-xs text-textMuted">
                {readiness.database?.connected
                  ? `Connected to ${readiness.database.database || 'MongoDB'}`
                  : 'Configure MONGODB_URI in backend/.env to attach persistent storage.'}
              </p>
            </div>
          ) : (
            <p className="text-sm text-textMuted">Unavailable while API server is offline.</p>
          )}
        </Card>

        <Card title="AI Layer Configuration">
          {loading ? (
            <div className="space-y-2">
              <Skeleton className="h-6 w-28" />
              <Skeleton className="h-4 w-44" />
            </div>
          ) : readiness ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm text-textSecondary">
                  <ShieldCheck className="h-4 w-4 text-textMuted" />
                  Provider Mode
                </span>
                <Badge variant={readiness.aiProvider === 'disabled' ? 'neutral' : 'info'}>
                  {readiness.aiProvider || 'disabled'}
                </Badge>
              </div>
              <p className="text-xs text-textMuted">
                AI capabilities run strictly server-side behind authorization & approval gates.
              </p>
            </div>
          ) : (
            <p className="text-sm text-textMuted">Unavailable while API server is offline.</p>
          )}
        </Card>
      </div>

      <Card
        title="Foundation Readiness Checklist"
        subtitle="Phase 05 establishes verified routing, Light/Dark theme persistence, reusable components, and API error handling."
      >
        <div className="flex flex-wrap items-center gap-3 text-sm text-textSecondary">
          <Activity className="h-4 w-4 text-[var(--accent-primary)] shrink-0" />
          <span>
            Domain modules (Authentication, Workspaces, ~500 Teams, Projects, Tasks, Meetings,
            Documents, GitHub, Notifications, AI, Analytics) plug sequentially into this shell in
            Phases 06–16.
          </span>
        </div>
      </Card>
    </div>
  );
}
