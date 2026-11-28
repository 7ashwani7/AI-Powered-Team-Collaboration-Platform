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
import { Meeting } from '../src/models/Meeting.js';
import { MeetingNote } from '../src/models/MeetingNote.js';
import { ActivityLog } from '../src/models/ActivityLog.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { clearTestOutbox, getTestOutbox } from '../src/integrations/email/emailService.js';

describe('Phase 11 Meeting Management API', () => {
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
      Meeting.deleteMany({}),
      MeetingNote.deleteMany({}),
      ActivityLog.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);
  });

  it('schedules meetings, records RSVPs & notes, and converts action items into tracked tasks', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Priya Lead',
      email: 'priya@meet.test',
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
      .send({ name: 'Meetings Space' });
    const wsId = wsRes.body.data.workspace.id;

    const projRes = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .send({ name: 'Release Q4', key: 'REL4', visibility: 'workspace' });
    const projectId = projRes.body.data.project.id;

    const meetRes = await request(app)
      .post('/api/v1/meetings')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .send({
        title: 'Sprint Planning',
        scheduledAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
        durationMinutes: 45,
        projectId,
        agenda: [{ topic: 'Review blockers', durationMinutes: 15 }],
      });
    expect(meetRes.status).toBe(201);
    const meetingId = meetRes.body.data.meeting.id;

    // Update RSVP & Attendance
    const rsvpRes = await request(app)
      .patch(`/api/v1/meetings/${meetingId}/rsvp`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .send({ rsvpStatus: 'accepted', attended: true });
    expect(rsvpRes.status).toBe(200);
    expect(rsvpRes.body.data.participant.attended).toBe(true);

    // Save collaborative notes & transcript
    const notesRes = await request(app)
      .put(`/api/v1/meetings/${meetingId}/notes`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .send({
        content: 'Agreed to harden JWT rotation before release.',
        transcript: 'Priya: Let us prioritize JWT rotation.',
      });
    expect(notesRes.status).toBe(200);
    expect(notesRes.body.data.notes.content).toContain('JWT rotation');

    // Add action item and convert to real Task
    const itemRes = await request(app)
      .post(`/api/v1/meetings/${meetingId}/action-items`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .send({ title: 'Audit refresh token reuse', assigneeId: userId });
    expect(itemRes.status).toBe(201);
    const itemId = itemRes.body.data.actionItem.id;

    const convertRes = await request(app)
      .post(`/api/v1/meetings/${meetingId}/action-items/${itemId}/convert`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId)
      .send({ priority: 'high' });
    expect(convertRes.status).toBe(201);
    expect(convertRes.body.data.task.taskKey).toBe('REL4-1');
    expect(convertRes.body.data.task.sourceMeetingId).toBe(meetingId);

    const detailRes = await request(app)
      .get(`/api/v1/meetings/${meetingId}`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Workspace-Id', wsId);
    expect(detailRes.body.data.meeting.notes.transcript).toContain('JWT rotation');
    expect(detailRes.body.data.meeting.actionItems[0].status).toBe('converted');
  });
});
