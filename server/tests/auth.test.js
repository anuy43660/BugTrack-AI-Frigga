import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { clearTestDb, setupTestDb, teardownTestDb } from './testHelper.js';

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
  it('auto-approves first bootstrap admin, prevents duplicate registration, and blocks public admin self-elevation', async () => {
    const adminRes = await request(app).post('/api/auth/register').send({
      name: 'Lead Admin',
      email: 'admin@test.dev',
      password: 'Password123!',
      role: 'ADMIN',
    });

    expect(adminRes.status).toBe(201);
    expect(adminRes.body.data.user.role).toBe('ADMIN');
    expect(adminRes.body.data.user.approvalStatus).toBe('APPROVED');
    expect(adminRes.body.data.user.password).toBeUndefined();
    expect(adminRes.body.data.token).toBeTruthy();

    const dupRes = await request(app).post('/api/auth/register').send({
      name: 'Duplicate Admin',
      email: 'admin@test.dev',
      password: 'Password123!',
      role: 'TESTER',
    });
    expect(dupRes.status).toBe(409);

    const escalationRes = await request(app).post('/api/auth/register').send({
      name: 'Sneaky Admin',
      email: 'sneaky@test.dev',
      password: 'Password123!',
      role: 'ADMIN',
    });
    expect(escalationRes.status).toBe(403);
  });

  it('requires admin approval for new public registrations before login is permitted', async () => {
    const adminRes = await request(app).post('/api/auth/register').send({
      name: 'Workspace Admin',
      email: 'admin@approve.dev',
      password: 'Password123!',
      role: 'ADMIN',
    });
    const adminToken = adminRes.body.data.token;

    // Public registration creates PENDING account without issuing a token
    const pendingRes = await request(app).post('/api/auth/register').send({
      name: 'Rohan Verma',
      email: 'rohan@approve.dev',
      password: 'Password123!',
      role: 'TESTER',
    });
    expect(pendingRes.status).toBe(201);
    expect(pendingRes.body.data.pendingApproval).toBe(true);
    expect(pendingRes.body.data.token).toBeUndefined();
    expect(pendingRes.body.data.user.approvalStatus).toBe('PENDING');

    // Login is blocked until admin approves
    const blockedLogin = await request(app).post('/api/auth/login').send({
      email: 'rohan@approve.dev',
      password: 'Password123!',
    });
    expect(blockedLogin.status).toBe(403);
    expect(blockedLogin.body.message).toBe(
      'Your request has been forwarded to admin, please wait for approval.'
    );

    // Admin approves registration
    const approveRes = await request(app)
      .patch(`/api/users/${pendingRes.body.data.user._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ approvalStatus: 'APPROVED' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.user.approvalStatus).toBe('APPROVED');

    // Approved user can now sign in and access protected routes
    const allowedLogin = await request(app).post('/api/auth/login').send({
      email: 'rohan@approve.dev',
      password: 'Password123!',
    });
    expect(allowedLogin.status).toBe(200);
    expect(allowedLogin.body.data.token).toBeTruthy();

    // Rejected registration remains blocked from login
    const secondReg = await request(app).post('/api/auth/register').send({
      name: 'Declined User',
      email: 'declined@approve.dev',
      password: 'Password123!',
      role: 'DEVELOPER',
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

  it('handles valid login, invalid login, /me, logout, and protected route enforcement', async () => {
    await request(app).post('/api/auth/register').send({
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
  });

  it('rejects expired, malformed, invalid-signature tokens and deactivated accounts', async () => {
    const adminRes = await request(app).post('/api/auth/register').send({
      name: 'Token Admin',
      email: 'tadmin@test.dev',
      password: 'Password123!',
      role: 'ADMIN',
    });
    const adminToken = adminRes.body.data.token;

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
      { sub: devId, role: 'DEVELOPER' },
      process.env.JWT_SECRET,
      { expiresIn: -10 }
    );
    const expired = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expired.status).toBe(401);

    // Invalid signature
    const wrongSig = jwt.sign({ sub: devId, role: 'DEVELOPER' }, 'wrong_secret_key_for_test_123456');
    const badSigRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${wrongSig}`);
    expect(badSigRes.status).toBe(401);

    // Missing credentials validation
    const missingCreds = await request(app).post('/api/auth/login').send({ email: 'bad-email' });
    expect(missingCreds.status).toBe(400);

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
