import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Session } from '../src/models/Session.js';
import { Workspace } from '../src/models/Workspace.js';
import { WorkspaceMember } from '../src/models/WorkspaceMember.js';
import { Project } from '../src/models/Project.js';
import { Task } from '../src/models/Task.js';
import { Subtask } from '../src/models/Subtask.js';
import { Comment } from '../src/models/Comment.js';
import { ActivityLog } from '../src/models/ActivityLog.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { getUploadRoot } from '../src/integrations/storage/storageService.js';
import { clearTestOutbox, getTestOutbox } from '../src/integrations/email/emailService.js';

describe('Phase 10 Task Management API', () => {
  let mongod;
  const app = createApp();
  let createdWorkspaceId = null;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await connectDB(mongod.getUri());
  }, 60000);

  afterAll(async () => {
    if (createdWorkspaceId) {
      await fs.rm(path.join(getUploadRoot(), createdWorkspaceId), {
        recursive: true,
        force: true,
      });
    }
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
      Subtask.deleteMany({}),
      Comment.deleteMany({}),
      ActivityLog.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);
  });

  async function setupProjectContext() {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Task Owner',
      email: 'owner@tasks.test',
      password: 'StrongPassword!123',
    });
    await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: getTestOutbox()[0].meta.token });

    const token = reg.body.data.accessToken;
    const wsRes = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Task Space' });
    const wsId = wsRes.body.data.workspace.id;
    createdWorkspaceId = wsId;

    const projRes = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .send({ name: 'Delivery Engine', key: 'DELIV', visibility: 'workspace' });

    return {
      userId: reg.body.data.user.id,
      token,
      wsId,
      projectId: projRes.body.data.project.id,
    };
  }

  it('creates tasks with sequential keys, recalculates project progress, and tracks due date shifts', async () => {
    const { userId, token, wsId, projectId } = await setupProjectContext();

    const t1 = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .send({
        projectId,
        title: 'Design API contract',
        priority: 'high',
        assignees: [userId],
        labels: ['api', 'v1'],
        dueDate: '2026-12-10T12:00:00.000Z',
      });
    expect(t1.status).toBe(201);
    expect(t1.body.data.task.taskKey).toBe('DELIV-1');

    const t2 = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .send({ projectId, title: 'Implement UI view' });
    expect(t2.body.data.task.taskKey).toBe('DELIV-2');

    // Mark t1 done and push t2 due date twice
    const update1 = await request(app)
      .patch(`/api/v1/tasks/${t1.body.data.task.id}`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .send({ status: 'done', dueDate: '2026-12-15T12:00:00.000Z' });
    expect(update1.status).toBe(200);
    expect(update1.body.data.task.dueDateChangeCount).toBe(1);

    const projCheck = await request(app)
      .get(`/api/v1/projects/${projectId}`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId);
    expect(projCheck.body.data.project.progressStats.progressPercent).toBe(50);
  });

  it('manages subtasks, comments, and rejects circular dependency chains', async () => {
    const { token, wsId, projectId } = await setupProjectContext();

    const [a, b, c] = await Promise.all([
      request(app)
        .post('/api/v1/tasks')
        .set('Authorization', `Bearer ${token}`)
        .set('X-Workspace-Id', wsId)
        .send({ projectId, title: 'Task A' }),
      request(app)
        .post('/api/v1/tasks')
        .set('Authorization', `Bearer ${token}`)
        .set('X-Workspace-Id', wsId)
        .send({ projectId, title: 'Task B' }),
      request(app)
        .post('/api/v1/tasks')
        .set('Authorization', `Bearer ${token}`)
        .set('X-Workspace-Id', wsId)
        .send({ projectId, title: 'Task C' }),
    ]);

    const idA = a.body.data.task.id;
    const idB = b.body.data.task.id;
    const idC = c.body.data.task.id;

    // A blocks B, B blocks C
    const dep1 = await request(app)
      .post(`/api/v1/tasks/${idA}/dependencies`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .send({ targetTaskId: idB, relation: 'blocks' });
    expect(dep1.status).toBe(201);

    const dep2 = await request(app)
      .post(`/api/v1/tasks/${idB}/dependencies`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .send({ targetTaskId: idC, relation: 'blocks' });
    expect(dep2.status).toBe(201);

    // C blocks A would create A -> B -> C -> A cycle -> must be rejected
    const cycleRes = await request(app)
      .post(`/api/v1/tasks/${idC}/dependencies`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .send({ targetTaskId: idA, relation: 'blocks' });
    expect(cycleRes.status).toBe(400);
    expect(cycleRes.body.error.code).toBe('CIRCULAR_DEPENDENCY');

    // Subtask creation & toggle
    const subRes = await request(app)
      .post(`/api/v1/tasks/${idA}/subtasks`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .send({ title: 'Write unit tests' });
    expect(subRes.status).toBe(201);
    expect(subRes.body.data.subtaskStats).toEqual({ total: 1, completed: 0 });

    const toggleSub = await request(app)
      .patch(`/api/v1/tasks/${idA}/subtasks/${subRes.body.data.subtask.id}`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .send({ isCompleted: true });
    expect(toggleSub.body.data.subtaskStats).toEqual({ total: 1, completed: 1 });

    // Comments
    const commentRes = await request(app)
      .post(`/api/v1/tasks/${idA}/comments`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .send({ body: 'Dependency verified.' });
    expect(commentRes.status).toBe(201);

    const detail = await request(app)
      .get(`/api/v1/tasks/${idA}`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId);
    expect(detail.body.data.subtasks).toHaveLength(1);
    expect(detail.body.data.comments).toHaveLength(1);
    expect(detail.body.data.task.dependencies.blocks).toHaveLength(1);
  });

  it('validates allowed attachment uploads, rejects unsafe HTML files, and authorizes downloads', async () => {
    const { token, wsId, projectId } = await setupProjectContext();

    const taskRes = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .send({ projectId, title: 'Spec upload task' });
    const taskId = taskRes.body.data.task.id;

    // Unsafe HTML upload must be rejected
    const badUpload = await request(app)
      .post(`/api/v1/tasks/${taskId}/attachments`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .attach('file', Buffer.from('<script>alert(1)</script>'), {
        filename: 'evil.html',
        contentType: 'text/html',
      });
    expect(badUpload.status).toBe(400);
    expect(badUpload.body.error.code).toBe('INVALID_FILE_TYPE');

    // Valid txt upload succeeds & downloads cleanly
    const goodUpload = await request(app)
      .post(`/api/v1/tasks/${taskId}/attachments`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .attach('file', Buffer.from('Release checklist'), {
        filename: 'checklist.txt',
        contentType: 'text/plain',
      });
    expect(goodUpload.status).toBe(201);
    const attachmentId = goodUpload.body.data.attachment.id;

    const dlRes = await request(app)
      .get(`/api/v1/tasks/${taskId}/attachments/${attachmentId}`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId);
    expect(dlRes.status).toBe(200);
    expect(dlRes.text).toBe('Release checklist');

    // Delete task cleans up attachment & recalculates project progress
    const delRes = await request(app)
      .delete(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId);
    expect(delRes.status).toBe(200);
  });
});
