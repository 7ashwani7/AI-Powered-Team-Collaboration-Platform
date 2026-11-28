import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Session } from '../src/models/Session.js';
import { Workspace } from '../src/models/Workspace.js';
import { WorkspaceMember } from '../src/models/WorkspaceMember.js';
import { Team } from '../src/models/Team.js';
import { Project } from '../src/models/Project.js';
import { Task } from '../src/models/Task.js';
import { Notification } from '../src/models/Notification.js';
import { AIInsight } from '../src/models/AIInsight.js';
import { AIRecommendation } from '../src/models/AIRecommendation.js';
import { ActivityLog } from '../src/models/ActivityLog.js';
import { clearTestOutbox, getTestOutbox } from '../src/integrations/email/emailService.js';

describe('Phase 08 Real-Data Main Dashboard API', () => {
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
      Project.deleteMany({}),
      Task.deleteMany({}),
      Notification.deleteMany({}),
      AIInsight.deleteMany({}),
      AIRecommendation.deleteMany({}),
      ActivityLog.deleteMany({}),
    ]);
  });

  async function setupOwnerAndWorkspace() {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Elena Owner',
      email: 'elena@dash.test',
      password: 'StrongPassword!123',
    });
    const token = getTestOutbox()[0].meta.token;
    await request(app).post('/api/v1/auth/verify-email').send({ token });

    const wsRes = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${reg.body.data.accessToken}`)
      .send({ name: 'Dashboard Org' });

    return {
      userId: reg.body.data.user.id,
      accessToken: reg.body.data.accessToken,
      workspaceId: wsRes.body.data.workspace.id,
    };
  }

  it('returns genuine zero counts and empty arrays when workspace has no projects or tasks', async () => {
    const { accessToken, workspaceId } = await setupOwnerAndWorkspace();

    const res = await request(app)
      .get('/api/v1/dashboard')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Workspace-Id', workspaceId);

    expect(res.status).toBe(200);
    expect(res.body.data.overview.projectsCount).toBe(0);
    expect(res.body.data.overview.myOpenTasksCount).toBe(0);
    expect(res.body.data.recentProjects).toEqual([]);
    expect(res.body.data.myTasks).toEqual([]);
    expect(res.body.data.upcomingDeadlines).toEqual([]);
    expect(res.body.data.aiInsights).toEqual([]);
  });

  it('aggregates actual persisted projects, tasks, overdue deadlines, notifications, and AI insights', async () => {
    const { userId, accessToken, workspaceId } = await setupOwnerAndWorkspace();

    const project = await Project.create({
      workspaceId,
      name: 'Core Migration',
      key: 'CORE',
      status: 'at_risk',
      priority: 'high',
      visibility: 'workspace',
      ownerId: userId,
      progressStats: { totalTasks: 2, completedTasks: 1, progressPercent: 50 },
    });

    const pastDue = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const soonDue = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);

    await Task.create([
      {
        workspaceId,
        projectId: project._id,
        taskKey: 'CORE-1',
        title: 'Migrate auth tokens',
        status: 'blocked',
        priority: 'critical',
        assignees: [userId],
        reporterId: userId,
        dueDate: pastDue,
      },
      {
        workspaceId,
        projectId: project._id,
        taskKey: 'CORE-2',
        title: 'Verify schema indexes',
        status: 'in_progress',
        priority: 'high',
        assignees: [userId],
        reporterId: userId,
        dueDate: soonDue,
      },
    ]);

    await Notification.create({
      workspaceId,
      recipientId: userId,
      type: 'task_assigned',
      title: 'Assigned CORE-1',
      message: 'You were assigned CORE-1',
      entityType: 'project',
      entityId: project._id,
      isRead: false,
    });

    await AIInsight.create({
      workspaceId,
      insightType: 'project_health',
      scopeType: 'project',
      scopeId: project._id,
      requestedBy: userId,
      healthStatus: 'at_risk',
      summary: '1 blocked overdue task detected on Core Migration.',
    });

    const res = await request(app)
      .get('/api/v1/dashboard')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Workspace-Id', workspaceId);

    expect(res.status).toBe(200);
    expect(res.body.data.overview.projectsCount).toBe(1);
    expect(res.body.data.overview.myOpenTasksCount).toBe(2);
    expect(res.body.data.overview.overdueTasksCount).toBe(1);
    expect(res.body.data.overview.blockedTasksCount).toBe(1);
    expect(res.body.data.overview.unreadNotificationsCount).toBe(1);
    expect(res.body.data.recentProjects[0].progressPercent).toBe(50);
    expect(res.body.data.myTasks).toHaveLength(2);
    expect(res.body.data.upcomingDeadlines).toHaveLength(2);
    expect(res.body.data.projectHealthSummary.statusBreakdown.at_risk).toBe(1);
    expect(res.body.data.aiInsights).toHaveLength(1);
  });
});
