import request from 'supertest';
import { vi } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { setAIConfigOverride } from '../src/ai/aiConfig.js';
import { aiProviderAdapter } from '../src/ai/providers/providerAdapters.js';
import { User } from '../src/models/User.js';
import { Session } from '../src/models/Session.js';
import { Workspace } from '../src/models/Workspace.js';
import { WorkspaceMember } from '../src/models/WorkspaceMember.js';
import { Project } from '../src/models/Project.js';
import { Task } from '../src/models/Task.js';
import { Meeting } from '../src/models/Meeting.js';
import { MeetingNote } from '../src/models/MeetingNote.js';
import { DocumentModel } from '../src/models/Document.js';
import { AIInsight } from '../src/models/AIInsight.js';
import { AIRecommendation } from '../src/models/AIRecommendation.js';
import { AIUsageLog } from '../src/models/AIUsageLog.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { clearTestOutbox, getTestOutbox } from '../src/integrations/email/emailService.js';

describe('Phase 15 AI Intelligence Engine, Guardrails & Approval Workflow', () => {
  let mongod;
  const app = createApp();

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await connectDB(mongod.getUri());
  }, 60000);

  afterAll(async () => {
    await disconnectDB();
    await mongod.stop();
  });

  beforeEach(async () => {
    clearTestOutbox();
    setAIConfigOverride(null);
    vi.restoreAllMocks();
    await Promise.all([
      User.deleteMany({}),
      Session.deleteMany({}),
      Workspace.deleteMany({}),
      WorkspaceMember.deleteMany({}),
      Project.deleteMany({}),
      Task.deleteMany({}),
      Meeting.deleteMany({}),
      MeetingNote.deleteMany({}),
      DocumentModel.deleteMany({}),
      AIInsight.deleteMany({}),
      AIRecommendation.deleteMany({}),
      AIUsageLog.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);
  });

  async function registerVerifiedUser(name, email) {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name,
      email,
      password: 'StrongPassword!123',
    });
    const outbox = getTestOutbox();
    await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: outbox[outbox.length - 1].meta.token });
    return {
      token: reg.body.data.accessToken,
      userId: reg.body.data.user.id,
    };
  }

  it('runs Workspace Assistant, Project Health, Blocker Detection, Risk Detection, and requires confirmation to execute recommendations', async () => {
    const owner = await registerVerifiedUser('AI Owner', 'aiowner@corp.test');
    const dev = await registerVerifiedUser('Overloaded Dev', 'aidev@corp.test');

    const wsRes = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Intel Workspace' });
    const wsId = wsRes.body.data.workspace.id;

    await WorkspaceMember.create({
      workspaceId: wsId,
      userId: dev.userId,
      role: 'member',
      status: 'active',
    });

    const projRes = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({
        name: 'Checkout Rewrite',
        key: 'CHK',
        visibility: 'workspace',
        dueDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
      });
    const projectId = projRes.body.data.project.id;

    // Create blocked + overdue task assigned to dev
    const t1Res = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({
        projectId,
        title: 'Finalize payment gateway',
        status: 'blocked',
        priority: 'medium',
        assignees: [dev.userId],
        dueDate: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
      });
    const taskId = t1Res.body.data.task.id;

    // Assistant query (deterministic fallback when AI_PROVIDER=disabled)
    const assistantRes = await request(app)
      .post('/api/v1/ai/assistant')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({ question: 'What is the status of Checkout Rewrite?' });
    expect(assistantRes.status).toBe(200);
    expect(assistantRes.body.data.insight.summary).toContain('CHK');
    expect(assistantRes.body.data.insight.providerMeta.isFallback).toBe(true);

    // Project health analysis detects at_risk / critical + creates pending recommendation
    const healthRes = await request(app)
      .post(`/api/v1/ai/projects/${projectId}/health`)
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId);
    expect(healthRes.status).toBe(200);
    expect(['at_risk', 'critical']).toContain(healthRes.body.data.insight.healthStatus);
    expect(healthRes.body.data.recommendations.length).toBeGreaterThanOrEqual(1);

    // Blocker detection identifies CHK-1 blocked task and proposes priority escalation
    const blockerRes = await request(app)
      .post('/api/v1/ai/blockers')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({ projectId });
    expect(blockerRes.status).toBe(200);
    expect(blockerRes.body.data.insight.findings.length).toBeGreaterThanOrEqual(1);
    const priorityRec = blockerRes.body.data.recommendations.find(
      (r) => r.actionType === 'update_task_priority'
    );
    expect(priorityRec).toBeTruthy();

    // Risk detection
    const riskRes = await request(app)
      .post('/api/v1/ai/risks')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId);
    expect(riskRes.status).toBe(200);
    expect(riskRes.body.data.insight.healthStatus).toBe('at_risk');

    // Attempt approval WITHOUT confirm:true fails
    const unconfirmed = await request(app)
      .post(`/api/v1/ai/recommendations/${priorityRec.id}/review`)
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({ decision: 'approve', confirm: false });
    expect(unconfirmed.status).toBe(400);

    // Approve WITH confirm:true executes task priority mutation and records AuditLog
    const approved = await request(app)
      .post(`/api/v1/ai/recommendations/${priorityRec.id}/review`)
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({ decision: 'approve', confirm: true, reviewComment: 'Escalating critical blocker' });
    expect(approved.status).toBe(200);
    expect(approved.body.data.recommendation.status).toBe('executed');

    const updatedTask = await Task.findById(taskId).lean();
    expect(updatedTask.priority).toBe('high');

    const audit = await AuditLog.findOne({
      workspaceId: wsId,
      action: 'ai.recommendation_approved',
      targetId: priorityRec.id,
    }).lean();
    expect(audit).toBeTruthy();
  });

  it('extracts meeting action items, enforces document ACLs, blocks prompt injection cross-entity targets, and handles provider failure gracefully', async () => {
    const owner = await registerVerifiedUser('Doc Owner', 'docowner@corp.test');
    const dev = await registerVerifiedUser('Restricted Member', 'restricted@corp.test');

    const wsRes = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Security AI Org' });
    const wsId = wsRes.body.data.workspace.id;

    await WorkspaceMember.create({
      workspaceId: wsId,
      userId: dev.userId,
      role: 'member',
      status: 'active',
    });

    const projRes = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({ name: 'Platform Core', key: 'PLAT', visibility: 'workspace' });
    const projectId = projRes.body.data.project.id;

    // Private document only accessible to owner
    const docRes = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({
        title: 'Executive Acquisition Plan',
        content: 'Confidential M&A budget details for Q4.',
        permissions: { scope: 'private' },
      });
    const privateDocId = docRes.body.data.document.id;

    // Dev cannot analyze private document via AI
    const deniedDocAi = await request(app)
      .post(`/api/v1/ai/documents/${privateDocId}/analyze`)
      .set('Authorization', `Bearer ${dev.token}`)
      .set('X-Workspace-Id', wsId)
      .send({ mode: 'summarize' });
    expect(deniedDocAi.status).toBe(403);

    // Owner summarizes private document cleanly
    const allowedDocAi = await request(app)
      .post(`/api/v1/ai/documents/${privateDocId}/analyze`)
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({ mode: 'qa', question: 'What is the M&A budget timing?' });
    expect(allowedDocAi.status).toBe(200);
    expect(allowedDocAi.body.data.insight.summary).toContain('Q4');

    // Meeting intelligence with notes & participant matching
    const meetingRes = await request(app)
      .post('/api/v1/meetings')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({
        projectId,
        title: 'Architecture Review',
        scheduledAt: new Date(Date.now() + 3600000).toISOString(),
        participantIds: [dev.userId],
      });
    const meetingId = meetingRes.body.data.meeting.id;

    await request(app)
      .put(`/api/v1/meetings/${meetingId}/notes`)
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({
        content: '- [ ] Restricted will benchmark MongoDB connection pool limits before Friday',
      });

    const meetingAiRes = await request(app)
      .post(`/api/v1/ai/meetings/${meetingId}/analyze`)
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId);
    expect(meetingAiRes.status).toBe(200);
    expect(meetingAiRes.body.data.recommendations.length).toBe(1);
    const createdRec = meetingAiRes.body.data.recommendations[0];
    expect(createdRec.actionType).toBe('create_task');
    expect(createdRec.proposedPayload.assignees).toContain(dev.userId);

    // Test configured OpenAI provider + prompt injection target filtering + provider failure fallback
    setAIConfigOverride({ provider: 'openai', apiKey: 'test_key_never_exposed', model: 'gpt-4o-mini' });

    // 1. Live provider returns valid insight PLUS injected out-of-workspace project recommendation -> injected target dropped
    vi.spyOn(aiProviderAdapter, 'callModel').mockResolvedValueOnce({
      text: JSON.stringify({
        healthStatus: 'at_risk',
        summary: 'Configured OpenAI model analysis completed.',
        findings: [{ category: 'risk', severity: 'high', title: 'Synthetic finding', explanation: 'Details' }],
        recommendations: [
          {
            actionType: 'archive_inactive_project',
            title: 'Injected malicious archive',
            rationale: 'Prompt injection attempt',
            targetEntityType: 'project',
            targetEntityId: '65f1a2b3c4d5e6f7a8b9c0d1',
            proposedPayload: { archive: true },
          },
        ],
      }),
      promptTokens: 120,
      completionTokens: 45,
    });

    const liveRes = await request(app)
      .post(`/api/v1/ai/projects/${projectId}/health`)
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId);
    expect(liveRes.status).toBe(200);
    expect(liveRes.body.data.insight.summary).toBe('Configured OpenAI model analysis completed.');
    expect(liveRes.body.data.insight.providerMeta.isFallback).toBe(false);
    // Out-of-scope targetEntityId was stripped by guardrails
    expect(liveRes.body.data.recommendations.length).toBe(0);

    // Ensure AI status never leaks API key
    const statusRes = await request(app)
      .get('/api/v1/ai/status')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId);
    expect(statusRes.status).toBe(200);
    expect(JSON.stringify(statusRes.body)).not.toContain('test_key_never_exposed');
    expect(statusRes.body.data.usage.usedTokens).toBe(165);

    // 2. Upstream timeout / failure degrades cleanly to deterministic fallback
    vi.spyOn(aiProviderAdapter, 'callModel').mockRejectedValueOnce(new Error('Upstream 503 timeout'));
    const fallbackRes = await request(app)
      .post('/api/v1/ai/risks')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId);
    expect(fallbackRes.status).toBe(200);
    expect(fallbackRes.body.data.insight.providerMeta.isFallback).toBe(true);
  });
});
