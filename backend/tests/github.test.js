import crypto from 'node:crypto';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { Session } from '../src/models/Session.js';
import { Workspace } from '../src/models/Workspace.js';
import { WorkspaceMember } from '../src/models/WorkspaceMember.js';
import { Project } from '../src/models/Project.js';
import { Task } from '../src/models/Task.js';
import { Integration } from '../src/models/Integration.js';
import { CodeActivity } from '../src/models/CodeActivity.js';
import { ActivityLog } from '../src/models/ActivityLog.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { encryptSecret } from '../src/utils/crypto.js';
import { GitHubAuthRevokedError, githubAdapter } from '../src/integrations/github/githubAdapter.js';
import { clearTestOutbox, getTestOutbox } from '../src/integrations/email/emailService.js';

describe('Phase 13 GitHub Integration, Sync, Webhooks & Revocation', () => {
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
    await Promise.all([
      User.deleteMany({}),
      Session.deleteMany({}),
      Workspace.deleteMany({}),
      WorkspaceMember.deleteMany({}),
      Project.deleteMany({}),
      Task.deleteMany({}),
      Integration.deleteMany({}),
      CodeActivity.deleteMany({}),
      ActivityLog.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);
  });

  async function setupIntegrationAndProject() {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'GitHub Admin',
      email: 'gh@corp.test',
      password: 'StrongPassword!123',
    });
    await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: getTestOutbox()[0].meta.token });

    const token = reg.body.data.accessToken;
    const userId = reg.body.data.user.id;

    const wsRes = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Code Org' });
    const wsId = wsRes.body.data.workspace.id;

    const projRes = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .send({ name: 'Core API', key: 'CORE', visibility: 'workspace' });
    const projectId = projRes.body.data.project.id;

    const taskRes = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .send({ projectId, title: 'Implement webhook verification' });
    const task = taskRes.body.data.task;

    const webhookSecret = 'test_github_webhook_secret_123';
    const integration = await Integration.create({
      workspaceId: wsId,
      provider: 'github',
      connectedBy: userId,
      externalAccountId: '99123',
      externalUsername: 'octocat-admin',
      accessTokenEncrypted: encryptSecret('gho_test_token', env.INTEGRATION_ENCRYPTION_KEY),
      webhookSecretEncrypted: encryptSecret(webhookSecret, env.INTEGRATION_ENCRYPTION_KEY),
      status: 'active',
      linkedRepositories: [
        {
          repoId: '101',
          fullName: 'acme/core-api',
          defaultBranch: 'main',
          projectId,
          webhookConfigured: true,
        },
      ],
    });

    return { token, wsId, projectId, task, webhookSecret, integration };
  }

  it('verifies HMAC SHA-256 webhook signatures, deduplicates deliveries, and auto-links task keys', async () => {
    const { token, wsId, task, webhookSecret } = await setupIntegrationAndProject();

    const payload = JSON.stringify({
      ref: 'refs/heads/main',
      repository: { full_name: 'acme/core-api' },
      commits: [
        {
          id: 'abc123def456',
          message: `feat: verify ${task.taskKey} hmac signature`,
          url: 'https://github.com/acme/core-api/commit/abc123def456',
          author: { username: 'dev1' },
          timestamp: new Date().toISOString(),
        },
      ],
    });

    // Invalid signature rejected with 401
    const badSig = await request(app)
      .post('/api/v1/integrations/github/webhooks')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'push')
      .set('X-GitHub-Delivery', 'deliv-001')
      .set('X-Hub-Signature-256', 'sha256=deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef')
      .send(payload);
    expect(badSig.status).toBe(401);
    expect(badSig.body.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');

    const validSig =
      'sha256=' + crypto.createHmac('sha256', webhookSecret).update(payload).digest('hex');

    const okWebhook = await request(app)
      .post('/api/v1/integrations/github/webhooks')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'push')
      .set('X-GitHub-Delivery', 'deliv-001')
      .set('X-Hub-Signature-256', validSig)
      .send(payload);
    expect(okWebhook.status).toBe(200);
    expect(okWebhook.body.data.processedEvents).toBe(1);

    // Duplicate delivery ID ignored safely
    const dupWebhook = await request(app)
      .post('/api/v1/integrations/github/webhooks')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'push')
      .set('X-GitHub-Delivery', 'deliv-001')
      .set('X-Hub-Signature-256', validSig)
      .send(payload);
    expect(dupWebhook.status).toBe(200);
    expect(dupWebhook.body.data.duplicate).toBe(true);

    // Verify activity appears and auto-linked to CORE-1 task
    const listRes = await request(app)
      .get('/api/v1/integrations/github/activities')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.activities).toHaveLength(1);
    expect(listRes.body.data.activities[0].linkedTasks[0].taskKey).toBe(task.taskKey);
  });

  it('synchronizes commits, PRs, branches and transitions gracefully when GitHub token is revoked', async () => {
    const { token, wsId, task } = await setupIntegrationAndProject();

    const commitSpy = vi.spyOn(githubAdapter, 'fetchCommits').mockResolvedValue([
      {
        sha: 'sha999',
        html_url: 'https://github.com/acme/core-api/commit/sha999',
        commit: { message: `fix(${task.taskKey}): handle edge case`, author: { date: new Date().toISOString() } },
        author: { login: 'dev2' },
      },
    ]);
    const prSpy = vi.spyOn(githubAdapter, 'fetchPullRequests').mockResolvedValue([
      {
        number: 42,
        title: `PR for ${task.taskKey}`,
        html_url: 'https://github.com/acme/core-api/pull/42',
        state: 'open',
        head: { ref: 'feat/core-1' },
        user: { login: 'dev2' },
        updated_at: new Date().toISOString(),
      },
    ]);
    const branchSpy = vi.spyOn(githubAdapter, 'fetchBranches').mockResolvedValue([
      { name: 'main' },
      { name: 'feat/core-1' },
    ]);

    const syncRes = await request(app)
      .post('/api/v1/integrations/github/sync')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .send({ fullName: 'acme/core-api' });
    expect(syncRes.status).toBe(200);
    expect(syncRes.body.data.syncedCount).toBe(4);

    // Simulate revoked GitHub OAuth permission -> marks integration status as 'revoked'
    commitSpy.mockRejectedValueOnce(new GitHubAuthRevokedError('Bad credentials'));

    const revokedSync = await request(app)
      .post('/api/v1/integrations/github/sync')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .send({ fullName: 'acme/core-api' });
    expect(revokedSync.status).toBe(401);
    expect(revokedSync.body.error.code).toBe('GITHUB_TOKEN_REVOKED');

    const statusRes = await request(app)
      .get('/api/v1/integrations/github/status')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId);
    expect(statusRes.body.data.status).toBe('revoked');

    commitSpy.mockRestore();
    prSpy.mockRestore();
    branchSpy.mockRestore();
  });
});
