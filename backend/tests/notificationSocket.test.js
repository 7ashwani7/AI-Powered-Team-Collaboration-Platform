import http from 'node:http';
import request from 'supertest';
import { io as createSocketClient } from 'socket.io-client';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { initSocketServer } from '../src/sockets/socketServer.js';
import { User } from '../src/models/User.js';
import { Session } from '../src/models/Session.js';
import { Workspace } from '../src/models/Workspace.js';
import { WorkspaceMember } from '../src/models/WorkspaceMember.js';
import { Project } from '../src/models/Project.js';
import { Task } from '../src/models/Task.js';
import { Meeting } from '../src/models/Meeting.js';
import { Comment } from '../src/models/Comment.js';
import { Notification } from '../src/models/Notification.js';
import { ActivityLog } from '../src/models/ActivityLog.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { clearTestOutbox, getTestOutbox } from '../src/integrations/email/emailService.js';

function waitForSocketEvent(socket, eventName, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for socket event: ${eventName}`));
    }, timeoutMs);

    socket.once(eventName, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

describe('Phase 14 Real-Time Notifications & Socket.IO', () => {
  let mongod;
  let httpServer;
  let ioServer;
  let serverUrl;
  const app = createApp();

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await connectDB(mongod.getUri());

    httpServer = http.createServer(app);
    ioServer = initSocketServer(httpServer);
    await new Promise((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        const addr = httpServer.address();
        serverUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  }, 60000);

  afterAll(async () => {
    if (ioServer) {
      await new Promise((resolve) => ioServer.close(resolve));
    }
    if (httpServer && httpServer.listening) {
      await new Promise((resolve) => httpServer.close(resolve));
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
      Meeting.deleteMany({}),
      Comment.deleteMany({}),
      Notification.deleteMany({}),
      ActivityLog.deleteMany({}),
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
    const verifyToken = outbox[outbox.length - 1].meta.token;
    await request(app).post('/api/v1/auth/verify-email').send({ token: verifyToken });
    return {
      token: reg.body.data.accessToken,
      userId: reg.body.data.user.id,
      sessionId: reg.body.data.sessionId,
    };
  }

  it('rejects unauthenticated and revoked-session Socket.IO connections', async () => {
    await expect(
      new Promise((resolve, reject) => {
        const sock = createSocketClient(serverUrl, {
          transports: ['websocket'],
          reconnection: false,
        });
        sock.on('connect', () => {
          sock.disconnect();
          resolve('connected');
        });
        sock.on('connect_error', (err) => {
          sock.disconnect();
          reject(err);
        });
      })
    ).rejects.toThrow(/Authentication token required/i);

    const user = await registerVerifiedUser('Revoked User', 'revoked@corp.test');
    await Session.updateOne({ _id: user.sessionId }, { $set: { isRevoked: true } });

    await expect(
      new Promise((resolve, reject) => {
        const sock = createSocketClient(serverUrl, {
          auth: { token: user.token },
          transports: ['websocket'],
          reconnection: false,
        });
        sock.on('connect', () => {
          sock.disconnect();
          resolve('connected');
        });
        sock.on('connect_error', (err) => {
          sock.disconnect();
          reject(err);
        });
      })
    ).rejects.toThrow(/Session invalid or revoked/i);
  });

  it('enforces cross-tenant room isolation and delivers real-time task notifications and updates', async () => {
    const owner = await registerVerifiedUser('Owner One', 'owner1@corp.test');
    const assignee = await registerVerifiedUser('Dev Two', 'dev2@corp.test');
    const outsider = await registerVerifiedUser('Outsider', 'outsider@other.test');

    const wsRes = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Realtime Org' });
    const wsId = wsRes.body.data.workspace.id;

    // Add assignee to Realtime Org
    await WorkspaceMember.create({
      workspaceId: wsId,
      userId: assignee.userId,
      role: 'member',
      status: 'active',
    });

    const projRes = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({ name: 'Socket App', key: 'SOCK', visibility: 'workspace' });
    const projectId = projRes.body.data.project.id;

    const assigneeSocket = createSocketClient(serverUrl, {
      auth: { token: assignee.token },
      transports: ['websocket'],
      reconnection: false,
    });
    const outsiderSocket = createSocketClient(serverUrl, {
      auth: { token: outsider.token },
      transports: ['websocket'],
      reconnection: false,
    });

    try {
      await Promise.all([
        waitForSocketEvent(assigneeSocket, 'connect'),
        waitForSocketEvent(outsiderSocket, 'connect'),
      ]);

      const subDenial = await new Promise((resolve) =>
        outsiderSocket.emit('workspace:subscribe', wsId, resolve)
      );
      expect(subDenial.ok).toBe(false);
      expect(subDenial.error).toMatch(/access denied/i);

      const wsSub = await new Promise((resolve) =>
        assigneeSocket.emit('workspace:subscribe', wsId, resolve)
      );
      expect(wsSub.ok).toBe(true);

      const projSub = await new Promise((resolve) =>
        assigneeSocket.emit('project:subscribe', projectId, resolve)
      );
      expect(projSub.ok).toBe(true);

      const notifPromise = waitForSocketEvent(assigneeSocket, 'notification:new');
      const taskEventPromise = waitForSocketEvent(assigneeSocket, 'task:created');

      const taskRes = await request(app)
        .post('/api/v1/tasks')
        .set('Authorization', `Bearer ${owner.token}`)
        .set('X-Workspace-Id', wsId)
        .send({
          projectId,
          title: 'Wire Socket notifications',
          assignees: [assignee.userId],
        });
      expect(taskRes.status).toBe(201);

      const [receivedNotif, receivedTaskEvent] = await Promise.all([notifPromise, taskEventPromise]);
      expect(receivedNotif.type).toBe('task_assigned');
      expect(receivedNotif.entityId).toBe(taskRes.body.data.task.id);
      expect(receivedTaskEvent.taskKey).toBe(taskRes.body.data.task.taskKey);

      // Comment with @mention triggers comment_mention notification
      const mentionPromise = waitForSocketEvent(assigneeSocket, 'notification:new');
      const commentRes = await request(app)
        .post(`/api/v1/tasks/${taskRes.body.data.task.id}/comments`)
        .set('Authorization', `Bearer ${owner.token}`)
        .set('X-Workspace-Id', wsId)
        .send({
          body: 'Please review this PR',
          mentions: [assignee.userId],
        });
      expect(commentRes.status).toBe(201);
      const mentionNotif = await mentionPromise;
      expect(mentionNotif.type).toBe('comment_mention');

      // List notifications and mark read / mark all read
      const listRes = await request(app)
        .get('/api/v1/notifications')
        .set('Authorization', `Bearer ${assignee.token}`)
        .set('X-Workspace-Id', wsId);
      expect(listRes.status).toBe(200);
      expect(listRes.body.data.unreadCount).toBe(2);

      const firstNotifId = listRes.body.data.notifications[0].id;
      const readOneRes = await request(app)
        .post(`/api/v1/notifications/${firstNotifId}/read`)
        .set('Authorization', `Bearer ${assignee.token}`)
        .set('X-Workspace-Id', wsId);
      expect(readOneRes.status).toBe(200);
      expect(readOneRes.body.data.notification.isRead).toBe(true);

      const readAllRes = await request(app)
        .post('/api/v1/notifications/mark-all-read')
        .set('Authorization', `Bearer ${assignee.token}`)
        .set('X-Workspace-Id', wsId);
      expect(readAllRes.status).toBe(200);
      expect(readAllRes.body.data.markedCount).toBe(1);
    } finally {
      assigneeSocket.disconnect();
      outsiderSocket.disconnect();
    }
  });

  it('respects user notification preferences and generates deduplicated deadline and meeting reminders', async () => {
    const owner = await registerVerifiedUser('Reminder Owner', 'remowner@corp.test');
    const member = await registerVerifiedUser('Dev Member', 'remdev@corp.test');

    const wsRes = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Reminder Org' });
    const wsId = wsRes.body.data.workspace.id;

    await WorkspaceMember.create({
      workspaceId: wsId,
      userId: member.userId,
      role: 'member',
      status: 'active',
    });

    const projRes = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({ name: 'Release Track', key: 'REL', visibility: 'workspace' });
    const projectId = projRes.body.data.project.id;

    // Disable taskAssigned notifications for member
    const prefRes = await request(app)
      .put('/api/v1/notifications/preferences')
      .set('Authorization', `Bearer ${member.token}`)
      .set('X-Workspace-Id', wsId)
      .send({ taskAssigned: false });
    expect(prefRes.status).toBe(200);
    expect(prefRes.body.data.preferences.taskAssigned).toBe(false);

    // Create task due in 6 hours assigned to member -> task_assigned suppressed, deadline_reminder enabled
    const dueSoon = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();
    await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({
        projectId,
        title: 'Urgent migration check',
        assignees: [member.userId],
        dueDate: dueSoon,
      });

    // Create meeting starting in 30 minutes with member invited
    const meetingSoon = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    await request(app)
      .post('/api/v1/meetings')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({
        title: 'Go/No-Go Check',
        scheduledAt: meetingSoon,
        durationMinutes: 30,
        participantIds: [member.userId],
      });

    // Trigger reminder scan
    const remRes1 = await request(app)
      .post('/api/v1/notifications/check-reminders')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId);
    expect(remRes1.status).toBe(200);
    // 1 deadline_reminder (member) + 2 meeting_reminders (owner & member) = 3
    expect(remRes1.body.data.createdCount).toBe(3);

    // Running reminder scan a second time is deduplicated
    const remRes2 = await request(app)
      .post('/api/v1/notifications/check-reminders')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId);
    expect(remRes2.status).toBe(200);
    expect(remRes2.body.data.createdCount).toBe(0);

    // Verify member notifications: has meeting_invite, deadline_reminder, meeting_reminder, but NO task_assigned
    const memberNotifs = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${member.token}`)
      .set('X-Workspace-Id', wsId);
    const types = memberNotifs.body.data.notifications.map((n) => n.type);
    expect(types).not.toContain('task_assigned');
    expect(types).toContain('deadline_reminder');
    expect(types).toContain('meeting_invite');
    expect(types).toContain('meeting_reminder');
  });
});
