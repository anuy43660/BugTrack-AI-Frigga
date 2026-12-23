import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import {
  clearTestDb,
  createTestAdmin,
  setupTestDb,
  teardownTestDb,
} from './testHelper.js';
import { JWT_AUDIENCE, JWT_ISSUER } from '../src/utils/jwt.js';

let app;

beforeAll(async () => {
  app = await setupTestDb();
});

beforeEach(async () => {
  await clearTestDb();
});

afterAll(async () => {
  await teardownTestDb();
});

describe('Authentication, Admin Approval & Role Authorization', () => {
  it('always assigns PENDING TESTER on public registration regardless of client role and prevents duplicate emails', async () => {
    const adminAttempt = await request(app).post('/api/auth/register').send({
      name: 'Attempted Admin',
      email: 'attempt-admin@test.dev',
      password: 'Password123!',
      role: 'ADMIN',
    });

    expect(adminAttempt.status).toBe(201);
    expect(adminAttempt.body.data.user.role).toBe('TESTER');
    expect(adminAttempt.body.data.user.approvalStatus).toBe('PENDING');
    expect(adminAttempt.body.data.pendingApproval).toBe(true);
    expect(adminAttempt.body.data.token).toBeUndefined();
    expect(adminAttempt.body.data.user.password).toBeUndefined();

    const devAttempt = await request(app).post('/api/auth/register').send({
      name: 'Attempted Dev',
      email: 'attempt-dev@test.dev',
      password: 'Password123!',
      role: 'DEVELOPER',
    });
    expect(devAttempt.status).toBe(201);
    expect(devAttempt.body.data.user.role).toBe('TESTER');
    expect(devAttempt.body.data.user.approvalStatus).toBe('PENDING');

    const unknownRole = await request(app).post('/api/auth/register').send({
      name: 'Unknown Role',
      email: 'unknown@test.dev',
      password: 'Password123!',
      role: 'SUPER_ROOT',
    });
    expect(unknownRole.status).toBe(201);
    expect(unknownRole.body.data.user.role).toBe('TESTER');

    const dupRes = await request(app).post('/api/auth/register').send({
      name: 'Duplicate',
      email: 'attempt-admin@test.dev',
      password: 'Password123!',
    });
    expect(dupRes.status).toBe(409);
  });

  it('requires admin approval for new public registrations before login is permitted', async () => {
    const { adminToken } = await createTestAdmin(app, { email: 'admin@approve.dev' });

    const pendingRes = await request(app).post('/api/auth/register').send({
      name: 'Rohan Verma',
      email: 'rohan@approve.dev',
      password: 'Password123!',
      role: 'TESTER',
    });
    expect(pendingRes.status).toBe(201);
    expect(pendingRes.body.data.pendingApproval).toBe(true);
    expect(pendingRes.body.data.token).toBeUndefined();

    const blockedLogin = await request(app).post('/api/auth/login').send({
      email: 'rohan@approve.dev',
      password: 'Password123!',
    });
    expect(blockedLogin.status).toBe(403);
    expect(blockedLogin.body.message).toBe(
      'Your request has been forwarded to admin, please wait for approval.'
    );

    const approveRes = await request(app)
      .patch(`/api/users/${pendingRes.body.data.user._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ approvalStatus: 'APPROVED' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.user.approvalStatus).toBe('APPROVED');

    const allowedLogin = await request(app).post('/api/auth/login').send({
      email: 'rohan@approve.dev',
      password: 'Password123!',
    });
    expect(allowedLogin.status).toBe(200);
    expect(allowedLogin.body.data.token).toBeTruthy();

    const secondReg = await request(app).post('/api/auth/register').send({
      name: 'Declined User',
      email: 'declined@approve.dev',
      password: 'Password123!',
    });
    await request(app)
      .patch(`/api/users/${secondReg.body.data.user._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ approvalStatus: 'REJECTED' });

    const rejectedLogin = await request(app).post('/api/auth/login').send({
      email: 'declined@approve.dev',
      password: 'Password123!',
    });
    expect(rejectedLogin.status).toBe(403);
    expect(rejectedLogin.body.message).toBe('Your request has been rejected.');
  });

  it('handles valid login, invalid login, /me, token revocation on logout, and role restrictions', async () => {
    const { adminToken } = await createTestAdmin(app);
    await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'QA Tester',
        email: 'qa@test.dev',
        password: 'Password123!',
        role: 'TESTER',
      });

    const badLogin = await request(app).post('/api/auth/login').send({
      email: 'qa@test.dev',
      password: 'WrongPassword!',
    });
    expect(badLogin.status).toBe(401);

    const goodLogin = await request(app).post('/api/auth/login').send({
      email: 'qa@test.dev',
      password: 'Password123!',
    });
    expect(goodLogin.status).toBe(200);
    const token = goodLogin.body.data.token;

    const unauthMe = await request(app).get('/api/auth/me');
    expect(unauthMe.status).toBe(401);

    const authMe = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(authMe.status).toBe(200);
    expect(authMe.body.data.user.email).toBe('qa@test.dev');

    const forbiddenProject = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Restricted', projectKey: 'RST' });
    expect(forbiddenProject.status).toBe(403);

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`);
    expect(logoutRes.status).toBe(200);

    // Previously issued JWT must be rejected immediately after logout
    const replayedMe = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(replayedMe.status).toBe(401);
  });

  it('rejects expired, malformed, invalid-signature, wrong-algorithm tokens and deactivated accounts', async () => {
    const { adminToken } = await createTestAdmin(app, { email: 'tadmin@test.dev' });

    const devRes = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Deactivated Dev',
        email: 'deact@test.dev',
        password: 'Password123!',
        role: 'DEVELOPER',
      });
    const devId = devRes.body.data.user._id;

    const devLogin = await request(app).post('/api/auth/login').send({
      email: 'deact@test.dev',
      password: 'Password123!',
    });
    const devToken = devLogin.body.data.token;

    // Malformed token
    const malformed = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not.a.valid.jwt');
    expect(malformed.status).toBe(401);

    // Expired token
    const expiredToken = jwt.sign(
      { sub: devId, tv: 0 },
      process.env.JWT_SECRET,
      { algorithm: 'HS256', issuer: JWT_ISSUER, audience: JWT_AUDIENCE, expiresIn: -10 }
    );
    const expired = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expired.status).toBe(401);

    // Unexpected algorithm (HS512) rejected
    const wrongAlgToken = jwt.sign(
      { sub: devId, tv: 0 },
      process.env.JWT_SECRET,
      { algorithm: 'HS512', issuer: JWT_ISSUER, audience: JWT_AUDIENCE, expiresIn: '1h' }
    );
    const wrongAlg = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${wrongAlgToken}`);
    expect(wrongAlg.status).toBe(401);

    // Unsigned alg:none token rejected
    const noneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const nonePayload = Buffer.from(
      JSON.stringify({ sub: devId, tv: 0, iss: JWT_ISSUER, aud: JWT_AUDIENCE, exp: Math.floor(Date.now() / 1000) + 3600 })
    ).toString('base64url');
    const algNone = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${noneHeader}.${nonePayload}.`);
    expect(algNone.status).toBe(401);

    // Malformed sub claim rejected
    const badSubToken = jwt.sign(
      { sub: 'not-an-object-id', tv: 0 },
      process.env.JWT_SECRET,
      { algorithm: 'HS256', issuer: JWT_ISSUER, audience: JWT_AUDIENCE, expiresIn: '1h' }
    );
    const badSub = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${badSubToken}`);
    expect(badSub.status).toBe(401);

    // Invalid signature rejected
    const wrongSig = jwt.sign(
      { sub: devId, tv: 0 },
      'wrong_secret_key_for_test_123456',
      { algorithm: 'HS256', issuer: JWT_ISSUER, audience: JWT_AUDIENCE, expiresIn: '1h' }
    );
    const badSigRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${wrongSig}`);
    expect(badSigRes.status).toBe(401);

    // Deactivated user blocked from both existing token and fresh login
    await request(app)
      .patch(`/api/users/${devId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });

    const deactivatedMe = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${devToken}`);
    expect(deactivatedMe.status).toBe(401);

    const deactivatedLogin = await request(app).post('/api/auth/login').send({
      email: 'deact@test.dev',
      password: 'Password123!',
    });
    expect(deactivatedLogin.status).toBe(403);
  });
});
