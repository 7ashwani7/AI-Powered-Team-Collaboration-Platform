import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Session } from '../src/models/Session.js';
import { Workspace } from '../src/models/Workspace.js';
import { WorkspaceMember } from '../src/models/WorkspaceMember.js';
import { Team } from '../src/models/Team.js';
import { TeamMember } from '../src/models/TeamMember.js';
import { Project } from '../src/models/Project.js';
import { Task } from '../src/models/Task.js';
import { ActivityLog } from '../src/models/ActivityLog.js';
import { clearTestOutbox, getTestOutbox } from '../src/integrations/email/emailService.js';

describe('Phase 16 Analytics & Reporting Engine', () => {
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
      Team.deleteMany({}),
      TeamMember.deleteMany({}),
      Project.deleteMany({}),
      Task.deleteMany({}),
      ActivityLog.deleteMany({}),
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

  it('computes real project progress, workload, deadline performance, enforces private ACL isolation, and exports formula-safe CSV', async () => {
    const owner = await registerVerifiedUser('Analytics Owner', 'anaowner@corp.test');
    const dev = await registerVerifiedUser('Dev Member', 'anadev@corp.test');

    const wsRes = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Metrics Corp' });
    const wsId = wsRes.body.data.workspace.id;

    await WorkspaceMember.create({
      workspaceId: wsId,
      userId: dev.userId,
      role: 'member',
      status: 'active',
    });

    const teamRes = await request(app)
      .post('/api/v1/teams')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({ name: 'Platform Eng', code: 'ENG' });
    const teamId = teamRes.body.data.team.id;

    await TeamMember.create({
      workspaceId: wsId,
      teamId,
      userId: dev.userId,
      role: 'team_member',
      addedBy: owner.userId,
    });

    const publicProj = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({
        name: 'API Gateway',
        key: 'API',
        visibility: 'workspace',
        assignedTeams: [teamId],
      });
    const pubProjId = publicProj.body.data.project.id;

    const privateProj = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({
        name: '=FORMULA(secret)',
        key: 'SEC',
        visibility: 'private',
      });
    const privProjId = privateProj.body.data.project.id;

    // 1 done on-time task & 1 overdue task in public project, 1 task in private project
    const t1Res = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({
        projectId: pubProjId,
        title: 'Build health endpoint',
        status: 'done',
        priority: 'high',
        assignees: [dev.userId],
        dueDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
      });
    expect(t1Res.status).toBe(201);

    const t2Res = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({
        projectId: pubProjId,
        title: 'Fix TLS timeout',
        status: 'blocked',
        priority: 'critical',
        assignees: [dev.userId],
        dueDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
      });
    expect(t2Res.status).toBe(201);

    const t3Res = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({
        projectId: privProjId,
        title: 'Private audit item',
      });
    expect(t3Res.status).toBe(201);

    // Owner sees both projects (3 total tasks)
    const ownerRes = await request(app)
      .get('/api/v1/analytics?days=30')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId);
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body.data.analytics.summary.totalProjects).toBe(2);
    expect(ownerRes.body.data.analytics.summary.totalTasks).toBe(3);
    expect(ownerRes.body.data.analytics.summary.onTimeRatePercent).toBe(100);
    expect(ownerRes.body.data.analytics.trends.length).toBe(30);

    // Dev (normal member) only sees workspace-visible API project (2 total tasks)
    const devRes = await request(app)
      .get('/api/v1/analytics?days=7')
      .set('Authorization', `Bearer ${dev.token}`)
      .set('X-Workspace-Id', wsId);
    expect(devRes.status).toBe(200);
    expect(devRes.body.data.analytics.summary.totalProjects).toBe(1);
    expect(devRes.body.data.analytics.summary.totalTasks).toBe(2);
    expect(devRes.body.data.analytics.summary.completionRatePercent).toBe(50);
    expect(devRes.body.data.analytics.summary.blockedTasks).toBe(1);
    expect(devRes.body.data.analytics.summary.overdueTasks).toBe(1);
    expect(devRes.body.data.analytics.memberWorkload[0].name).toBe('Dev Member');
    expect(devRes.body.data.analytics.teamWorkload[0].code).toBe('ENG');
    expect(devRes.body.data.analytics.trends.length).toBe(7);

    // CSV export escapes formula-injection project names ('=FORMULA(secret))
    const csvRes = await request(app)
      .get('/api/v1/analytics/export?format=csv')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain("'=FORMULA(secret)");
  });
});
