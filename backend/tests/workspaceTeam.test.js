import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Session } from '../src/models/Session.js';
import { Workspace } from '../src/models/Workspace.js';
import { WorkspaceMember } from '../src/models/WorkspaceMember.js';
import { WorkspaceInvitation } from '../src/models/WorkspaceInvitation.js';
import { Team } from '../src/models/Team.js';
import { TeamMember } from '../src/models/TeamMember.js';
import { ActivityLog } from '../src/models/ActivityLog.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { clearTestOutbox, getTestOutbox } from '../src/integrations/email/emailService.js';

describe('Phase 07 Workspace & ~500-Team Management', () => {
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
      WorkspaceInvitation.deleteMany({}),
      Team.deleteMany({}),
      TeamMember.deleteMany({}),
      ActivityLog.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);
  });

  async function createVerifiedUser(name, email) {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name,
      email,
      password: 'StrongPassword!123',
    });
    const outbox = getTestOutbox();
    const verifyToken = outbox[outbox.length - 1].meta.token;
    await request(app).post('/api/v1/auth/verify-email').send({ token: verifyToken });
    return {
      userId: reg.body.data.user.id,
      token: reg.body.data.accessToken,
      email,
    };
  }

  it('creates workspaces, switches workspaces, and enforces cross-tenant isolation', async () => {
    const ownerA = await createVerifiedUser('Owner A', 'ownera@corp.test');
    const ownerB = await createVerifiedUser('Owner B', 'ownerb@corp.test');

    const wsARes = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${ownerA.token}`)
      .send({ name: 'Acme Enterprise' });
    expect(wsARes.status).toBe(201);
    const wsAId = wsARes.body.data.workspace.id;

    const wsBRes = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${ownerB.token}`)
      .send({ name: 'Beta Org' });
    const wsBId = wsBRes.body.data.workspace.id;

    // Cross-tenant attempt by Owner B against Workspace A must be blocked (403)
    const crossTenant = await request(app)
      .get('/api/v1/teams')
      .set('Authorization', `Bearer ${ownerB.token}`)
      .set('X-Workspace-Id', wsAId);
    expect(crossTenant.status).toBe(403);
    expect(crossTenant.body.error.code).toBe('WORKSPACE_ACCESS_DENIED');

    // Switch workspace for Owner A
    const wsA2Res = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${ownerA.token}`)
      .send({ name: 'Acme R&D' });
    const wsA2Id = wsA2Res.body.data.workspace.id;

    const switchRes = await request(app)
      .post(`/api/v1/workspaces/${wsA2Id}/switch`)
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(switchRes.status).toBe(200);
    expect(switchRes.body.data.workspace.id).toBe(wsA2Id);

    const listRes = await request(app)
      .get('/api/v1/workspaces')
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(listRes.body.data.workspaces).toHaveLength(2);
    expect(wsBId).toBeTruthy();
  });

  it('supports member invitation, email mismatch rejection, role updates, and sole-owner protection', async () => {
    const owner = await createVerifiedUser('Elena Owner', 'elena@corp.test');
    const invitee = await createVerifiedUser('Marcus Dev', 'marcus@corp.test');
    const stranger = await createVerifiedUser('Stranger', 'stranger@corp.test');

    const wsRes = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Unified Engineering' });
    const wsId = wsRes.body.data.workspace.id;

    clearTestOutbox();
    const inviteRes = await request(app)
      .post('/api/v1/workspaces/current/invitations')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({ email: invitee.email, role: 'admin' });
    expect(inviteRes.status).toBe(201);

    const inviteToken = getTestOutbox()[0].meta.token;

    // Different user email cannot accept Marcus's invitation
    const wrongAccept = await request(app)
      .post('/api/v1/workspaces/invitations/accept')
      .set('Authorization', `Bearer ${stranger.token}`)
      .send({ token: inviteToken });
    expect(wrongAccept.status).toBe(403);
    expect(wrongAccept.body.error.code).toBe('INVITE_EMAIL_MISMATCH');

    // Marcus accepts invitation
    const okAccept = await request(app)
      .post('/api/v1/workspaces/invitations/accept')
      .set('Authorization', `Bearer ${invitee.token}`)
      .send({ token: inviteToken });
    expect(okAccept.status).toBe(200);
    expect(okAccept.body.data.role).toBe('admin');

    // Sole owner cannot be demoted
    const soleOwnerDemote = await request(app)
      .patch(`/api/v1/workspaces/current/members/${owner.userId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({ role: 'member' });
    expect(soleOwnerDemote.status).toBe(400);
    expect(soleOwnerDemote.body.error.code).toBe('SOLE_OWNER_REQUIRED');

    // Admin cannot remove Owner
    const adminRemoveOwner = await request(app)
      .delete(`/api/v1/workspaces/current/members/${owner.userId}`)
      .set('Authorization', `Bearer ${invitee.token}`)
      .set('X-Workspace-Id', wsId);
    expect(adminRemoveOwner.status).toBe(403);
  });

  it('scales cleanly to 500 teams in one unified workspace with paginated search and team roles', async () => {
    const owner = await createVerifiedUser('Workspace Admin', 'admin@scale500.test');
    const member = await createVerifiedUser('Squad Member', 'dev@scale500.test');

    const wsRes = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Scale 500 Workspace' });
    const wsId = wsRes.body.data.workspace.id;

    // Add member directly to workspace
    await WorkspaceMember.create({
      workspaceId: wsId,
      userId: member.userId,
      role: 'member',
      status: 'active',
    });

    // Bulk insert 500 teams to verify ~500-team scale directory & search
    const departments = ['Platform', 'Product', 'Security', 'Data', 'Core'];
    const docs = Array.from({ length: 500 }, (_, i) => ({
      workspaceId: wsId,
      name: `Team ${String(i + 1).padStart(3, '0')}`,
      code: `TM-${String(i + 1).padStart(3, '0')}`,
      department: departments[i % departments.length],
      createdBy: owner.userId,
      memberCount: 0,
    }));
    await Team.insertMany(docs);

    const page1 = await request(app)
      .get('/api/v1/teams?page=1&limit=25')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId);
    expect(page1.status).toBe(200);
    expect(page1.body.data.teams).toHaveLength(25);
    expect(page1.body.meta.total).toBe(500);
    expect(page1.body.meta.totalPages).toBe(20);

    const filtered = await request(app)
      .get('/api/v1/teams?search=TM-499&department=Data')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId);
    expect(filtered.status).toBe(200);
    expect(filtered.body.data.teams).toHaveLength(1);
    expect(filtered.body.data.teams[0].code).toBe('TM-499');

    // Create a live team via API, assign member as team_lead, and verify overview + activity
    const createdTeam = await request(app)
      .post('/api/v1/teams')
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({ name: 'Checkout Core', code: 'CHK_CORE', department: 'Payments' });
    expect(createdTeam.status).toBe(201);
    const teamId = createdTeam.body.data.team.id;

    const addMember = await request(app)
      .post(`/api/v1/teams/${teamId}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .set('X-Workspace-Id', wsId)
      .send({ userId: member.userId, role: 'team_lead' });
    expect(addMember.status).toBe(201);

    const overview = await request(app)
      .get(`/api/v1/teams/${teamId}`)
      .set('Authorization', `Bearer ${member.token}`)
      .set('X-Workspace-Id', wsId);
    expect(overview.status).toBe(200);
    expect(overview.body.data.team.memberCount).toBe(2);
    expect(overview.body.data.callerTeamRole).toBe('team_lead');
    expect(overview.body.data.activity.length).toBeGreaterThanOrEqual(2);
  });
});
