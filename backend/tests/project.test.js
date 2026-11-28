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
import { AuditLog } from '../src/models/AuditLog.js';
import { recalculateProjectProgress } from '../src/services/projectService.js';
import { clearTestOutbox, getTestOutbox } from '../src/integrations/email/emailService.js';

describe('Phase 09 Project Management API', () => {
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
      AuditLog.deleteMany({}),
    ]);
  });

  async function setupContext() {
    const regOwner = await request(app).post('/api/v1/auth/register').send({
      name: 'Owner User',
      email: 'owner@proj.test',
      password: 'StrongPassword!123',
    });
    await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: getTestOutbox()[0].meta.token });

    clearTestOutbox();
    const regMember = await request(app).post('/api/v1/auth/register').send({
      name: 'Member User',
      email: 'member@proj.test',
      password: 'StrongPassword!123',
    });
    await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: getTestOutbox()[0].meta.token });

    const wsRes = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${regOwner.body.data.accessToken}`)
      .send({ name: 'Projects Org' });
    const wsId = wsRes.body.data.workspace.id;

    await WorkspaceMember.create({
      workspaceId: wsId,
      userId: regMember.body.data.user.id,
      role: 'member',
      status: 'active',
    });

    const teamRes = await request(app)
      .post('/api/v1/teams')
      .set('Authorization', `Bearer ${regOwner.body.data.accessToken}`)
      .set('X-Workspace-Id', wsId)
      .send({ name: 'Platform Core', code: 'PLAT' });

    return {
      wsId,
      teamId: teamRes.body.data.team.id,
      owner: { id: regOwner.body.data.user.id, token: regOwner.body.data.accessToken },
      member: { id: regMember.body.data.user.id, token: regMember.body.data.accessToken },
    };
  }

  it('creates projects with team assignment, validates keys/dates, and updates/archives/restores', async () => {
    const { wsId, teamId, owner } = await setupContext();

    const invalidDate = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({
        name: 'Bad Dates',
        key: 'BAD',
        startDate: '2026-12-10T00:00:00.000Z',
        dueDate: '2026-12-01T00:00:00.000Z',
      });
    expect(invalidDate.status).toBe(422);

    const createRes = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({
        name: 'Payment Gateway v2',
        key: 'PAY2',
        priority: 'high',
        status: 'active',
        visibility: 'team',
        assignedTeams: [teamId],
      });
    expect(createRes.status).toBe(201);
    const projectId = createRes.body.data.project.id;

    const dupKey = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({ name: 'Duplicate Key', key: 'PAY2' });
    expect(dupKey.status).toBe(409);

    const patchRes = await request(app)
      .patch(`/api/v1/projects/${projectId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({ priority: 'critical', status: 'at_risk' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.project.priority).toBe('critical');

    const archiveRes = await request(app)
      .post(`/api/v1/projects/${projectId}/archive`)
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId);
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.data.project.status).toBe('archived');

    const restoreRes = await request(app)
      .post(`/api/v1/projects/${projectId}/restore`)
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId);
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.data.project.status).toBe('active');

    const activityRes = await request(app)
      .get(`/api/v1/projects/${projectId}/activity`)
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId);
    expect(activityRes.status).toBe(200);
    expect(activityRes.body.data.activity.length).toBeGreaterThanOrEqual(4);
  });

  it('enforces private project visibility and computes real progress from tasks', async () => {
    const { wsId, owner, member } = await setupContext();

    const privateProj = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({ name: 'Confidential Audit', key: 'AUDIT', visibility: 'private' });
    const projectId = privateProj.body.data.project.id;

    // Non-listed member cannot access private project
    const forbiddenRes = await request(app)
      .get(`/api/v1/projects/${projectId}`)
      .set('Authorization', `Bearer ${member.token}`)
      .set('X-Workspace-Id', wsId);
    expect(forbiddenRes.status).toBe(403);

    // Recalculate progress from persisted tasks
    await Task.create([
      {
        workspaceId: wsId,
        projectId,
        taskKey: 'AUDIT-1',
        title: 'Task 1',
        status: 'done',
        reporterId: owner.id,
      },
      {
        workspaceId: wsId,
        projectId,
        taskKey: 'AUDIT-2',
        title: 'Task 2',
        status: 'done',
        reporterId: owner.id,
      },
      {
        workspaceId: wsId,
        projectId,
        taskKey: 'AUDIT-3',
        title: 'Task 3',
        status: 'in_progress',
        reporterId: owner.id,
      },
    ]);

    const stats = await recalculateProjectProgress(wsId, projectId);
    expect(stats).toEqual({ totalTasks: 3, completedTasks: 2, progressPercent: 67 });

    const detail = await request(app)
      .get(`/api/v1/projects/${projectId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId);
    expect(detail.body.data.project.progressStats.progressPercent).toBe(67);
  });
});
