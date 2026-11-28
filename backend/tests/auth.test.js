import express from 'express';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Session } from '../src/models/Session.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { clearTestOutbox, getTestOutbox } from '../src/integrations/email/emailService.js';
import { requireRoles } from '../src/middleware/auth.js';
import { errorHandler } from '../src/middleware/errorHandler.js';

describe('Phase 06 Authentication, Sessions & RBAC', () => {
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
      AuditLog.deleteMany({}),
    ]);
  });

  const validUser = {
    name: 'Elena Vance',
    email: 'elena@enterprise.test',
    password: 'StrongPassword!123',
    jobTitle: 'VP Engineering',
  };

  it('registers a user, rejects duplicate emails, and sends verification email', async () => {
    const res = await request(app).post('/api/v1/auth/register').send(validUser);
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe(validUser.email);
    expect(res.body.data.user.isEmailVerified).toBe(false);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.headers['set-cookie']?.[0]).toContain('unifiedops_rt=');

    const outbox = getTestOutbox();
    expect(outbox).toHaveLength(1);
    expect(outbox[0].meta.type).toBe('email_verification');

    const dupRes = await request(app).post('/api/v1/auth/register').send(validUser);
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('EMAIL_EXISTS');
  });

  it('rejects weak passwords with 422 validation details', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Weak User',
      email: 'weak@enterprise.test',
      password: 'password',
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('enforces email verification and completes verification token flow', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send(validUser);
    const token = reg.body.data.accessToken;

    const blockedRes = await request(app)
      .get('/api/v1/auth/verified-status')
      .set('Authorization', `Bearer ${token}`);
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body.error.code).toBe('EMAIL_NOT_VERIFIED');

    const verificationToken = getTestOutbox()[0].meta.token;
    const verifyRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: verificationToken });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.user.isEmailVerified).toBe(true);

    const allowedRes = await request(app)
      .get('/api/v1/auth/verified-status')
      .set('Authorization', `Bearer ${token}`);
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.body.data.verified).toBe(true);
  });

  it('protects /auth/me, supports refresh token rotation, and revokes access immediately on logout', async () => {
    const unauth = await request(app).get('/api/v1/auth/me');
    expect(unauth.status).toBe(401);

    const agent = request.agent(app);
    await agent.post('/api/v1/auth/register').send(validUser);

    const loginRes = await agent.post('/api/v1/auth/login').send({
      email: validUser.email,
      password: validUser.password,
    });
    expect(loginRes.status).toBe(200);
    const accessToken = loginRes.body.data.accessToken;

    const meRes = await agent
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe(validUser.email);

    const refreshRes = await agent.post('/api/v1/auth/refresh');
    expect(refreshRes.status).toBe(200);
    const refreshedAccess = refreshRes.body.data.accessToken;
    expect(refreshedAccess).toBeTruthy();

    const logoutRes = await agent
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${refreshedAccess}`);
    expect(logoutRes.status).toBe(200);

    // Revoked session must reject previously valid access token immediately
    const postLogoutMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${refreshedAccess}`);
    expect(postLogoutMe.status).toBe(401);
    expect(postLogoutMe.body.error.code).toBe('SESSION_REVOKED');
  });

  it('handles forgot-password without email enumeration and revokes all sessions on reset', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send(validUser);
    const oldAccess = reg.body.data.accessToken;
    clearTestOutbox();

    const unknownForgot = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'missing@enterprise.test' });
    expect(unknownForgot.status).toBe(200);
    expect(getTestOutbox()).toHaveLength(0);

    const knownForgot = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: validUser.email });
    expect(knownForgot.status).toBe(200);
    expect(getTestOutbox()).toHaveLength(1);
    const resetToken = getTestOutbox()[0].meta.token;

    const resetRes = await request(app).post('/api/v1/auth/reset-password').send({
      token: resetToken,
      newPassword: 'UpdatedPassword!456',
    });
    expect(resetRes.status).toBe(200);

    // Old session/token must fail after password reset
    const oldMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${oldAccess}`);
    expect(oldMe.status).toBe(401);

    const newLogin = await request(app).post('/api/v1/auth/login').send({
      email: validUser.email,
      password: 'UpdatedPassword!456',
    });
    expect(newLogin.status).toBe(200);
  });

  it('lists and revokes individual and other active sessions', async () => {
    const s1 = await request(app).post('/api/v1/auth/register').send(validUser);
    const s2 = await request(app).post('/api/v1/auth/login').send({
      email: validUser.email,
      password: validUser.password,
    });

    const listRes = await request(app)
      .get('/api/v1/auth/sessions')
      .set('Authorization', `Bearer ${s2.body.data.accessToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.sessions).toHaveLength(2);

    const revokeOther = await request(app)
      .delete('/api/v1/auth/sessions')
      .set('Authorization', `Bearer ${s2.body.data.accessToken}`);
    expect(revokeOther.status).toBe(200);
    expect(revokeOther.body.data.revokedCount).toBe(1);

    const oldSessionCheck = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${s1.body.data.accessToken}`);
    expect(oldSessionCheck.status).toBe(401);
  });

  it('enforces RBAC role authorization via requireRoles middleware', async () => {
    const rbacApp = express();
    rbacApp.get(
      '/admin-only',
      (req, _res, next) => {
        req.workspaceRole = req.headers['x-test-role'];
        next();
      },
      requireRoles('owner', 'admin'),
      (_req, res) => res.json({ success: true })
    );
    rbacApp.use(errorHandler);

    const denied = await request(rbacApp).get('/admin-only').set('x-test-role', 'member');
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('INSUFFICIENT_ROLE');

    const allowed = await request(rbacApp).get('/admin-only').set('x-test-role', 'admin');
    expect(allowed.status).toBe(200);
  });
});
