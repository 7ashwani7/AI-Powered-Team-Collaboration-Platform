import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Session } from '../src/models/Session.js';
import { Workspace } from '../src/models/Workspace.js';
import { WorkspaceMember } from '../src/models/WorkspaceMember.js';
import { Folder } from '../src/models/Folder.js';
import { DocumentModel } from '../src/models/Document.js';
import { DocumentVersion } from '../src/models/DocumentVersion.js';
import { ActivityLog } from '../src/models/ActivityLog.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { clearTestOutbox, getTestOutbox } from '../src/integrations/email/emailService.js';

describe('Phase 12 Document Management, ACLs & Versioning API', () => {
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
      Folder.deleteMany({}),
      DocumentModel.deleteMany({}),
      DocumentVersion.deleteMany({}),
      ActivityLog.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);
  });

  async function setupUsers() {
    const regOwner = await request(app).post('/api/v1/auth/register').send({
      name: 'Owner',
      email: 'owner@docs.test',
      password: 'StrongPassword!123',
    });
    await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: getTestOutbox()[0].meta.token });

    clearTestOutbox();
    const regMember = await request(app).post('/api/v1/auth/register').send({
      name: 'Teammate',
      email: 'member@docs.test',
      password: 'StrongPassword!123',
    });
    await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: getTestOutbox()[0].meta.token });

    const wsRes = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${regOwner.body.data.accessToken}`)
      .send({ name: 'Knowledge Org' });
    const wsId = wsRes.body.data.workspace.id;

    await WorkspaceMember.create({
      workspaceId: wsId,
      userId: regMember.body.data.user.id,
      role: 'member',
      status: 'active',
    });

    return {
      wsId,
      owner: { id: regOwner.body.data.user.id, token: regOwner.body.data.accessToken },
      member: { id: regMember.body.data.user.id, token: regMember.body.data.accessToken },
    };
  }

  it('creates nested folders, documents, immutable version history, and restores older versions', async () => {
    const { wsId, owner } = await setupUsers();

    const f1 = await request(app)
      .post('/api/v1/folders')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({ name: 'Engineering' });
    expect(f1.status).toBe(201);

    const f2 = await request(app)
      .post('/api/v1/folders')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({ name: 'RFCs', parentFolderId: f1.body.data.folder.id });
    expect(f2.status).toBe(201);
    expect(f2.body.data.folder.ancestors).toContain(f1.body.data.folder.id);

    const docRes = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({
        title: 'API Spec',
        content: 'Version 1 baseline spec',
        folderId: f2.body.data.folder.id,
        tags: ['architecture'],
      });
    expect(docRes.status).toBe(201);
    const docId = docRes.body.data.document.id;

    const editRes = await request(app)
      .patch(`/api/v1/documents/${docId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({ content: 'Version 2 revised spec', changeSummary: 'Updated endpoints' });
    expect(editRes.body.data.document.currentVersion).toBe(2);

    const restoreRes = await request(app)
      .post(`/api/v1/documents/${docId}/versions/1/restore`)
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId);
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.data.document.currentVersion).toBe(3);
    expect(restoreRes.body.data.document.content).toBe('Version 1 baseline spec');

    const detail = await request(app)
      .get(`/api/v1/documents/${docId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId);
    expect(detail.body.data.versions).toHaveLength(3);
  });

  it('enforces private document ACLs and prevents unauthorized search leaks', async () => {
    const { wsId, owner, member } = await setupUsers();

    const secretDoc = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({
        title: 'Executive Merger Plan',
        content: 'Confidential merger details',
        permissions: { scope: 'private', acl: [] },
      });
    const docId = secretDoc.body.data.document.id;

    // Member cannot read or find via search
    const readBlocked = await request(app)
      .get(`/api/v1/documents/${docId}`)
      .set('Authorization', `Bearer ${member.token}`)
      .set('X-Workspace-Id', wsId);
    expect(readBlocked.status).toBe(403);

    const searchBlocked = await request(app)
      .get('/api/v1/documents?search=Merger')
      .set('Authorization', `Bearer ${member.token}`)
      .set('X-Workspace-Id', wsId);
    expect(searchBlocked.status).toBe(200);
    expect(searchBlocked.body.data.documents).toHaveLength(0);

    // Owner grants view ACL to member -> search & read succeed, edit remains blocked
    await request(app)
      .put(`/api/v1/documents/${docId}/permissions`)
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({
        scope: 'custom',
        acl: [{ subjectType: 'user', subjectId: member.id, access: 'view' }],
      });

    const searchAllowed = await request(app)
      .get('/api/v1/documents?search=Merger')
      .set('Authorization', `Bearer ${member.token}`)
      .set('X-Workspace-Id', wsId);
    expect(searchAllowed.body.data.documents).toHaveLength(1);

    const editBlocked = await request(app)
      .patch(`/api/v1/documents/${docId}`)
      .set('Authorization', `Bearer ${member.token}`)
      .set('X-Workspace-Id', wsId)
      .send({ content: 'Unauthorized edit' });
    expect(editBlocked.status).toBe(403);
  });
});
