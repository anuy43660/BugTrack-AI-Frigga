import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import {
  clearTestDb,
  createTestAdmin,
  setupTestDb,
  teardownTestDb,
} from './testHelper.js';
import { createApp } from '../src/app.js';
import { Counter } from '../src/models/Counter.js';
import { User } from '../src/models/User.js';
import {
  ADMIN_BOOTSTRAP_LOCK_ID,
  provisionInitialAdmin,
  recoverAbandonedBootstrapLock,
} from '../src/services/bootstrapAdminService.js';
import { fileStorage } from '../src/utils/storage.js';
import { parseExpiryToMs } from '../src/utils/jwt.js';

let app;

beforeAll(async () => {
  app = await setupTestDb();
});

beforeEach(async () => {
  await clearTestDb();
  vi.restoreAllMocks();
  delete process.env.TEST_ENFORCE_AUTH_RATE_LIMIT;
  delete process.env.LOGIN_RATE_LIMIT_MAX;
  delete process.env.JWT_EXPIRES_IN;
});

afterAll(async () => {
  await teardownTestDb();
});

describe('Security Hardening Regression Suite', () => {
  it('prevents bootstrap race conditions on concurrent public registrations and one-time admin provisioning', async () => {
    // Concurrent public registrations on an empty DB must never produce an ADMIN
    const publicResults = await Promise.all([
      request(app).post('/api/auth/register').send({
        name: 'Race One',
        email: 'race1@test.dev',
        password: 'Password123!',
        role: 'ADMIN',
      }),
      request(app).post('/api/auth/register').send({
        name: 'Race Two',
        email: 'race2@test.dev',
        password: 'Password123!',
        role: 'DEVELOPER',
      }),
      request(app).post('/api/auth/register').send({
        name: 'Race Three',
        email: 'race3@test.dev',
        password: 'Password123!',
        role: 'ADMIN',
      }),
    ]);

    for (const res of publicResults) {
      expect(res.status).toBe(201);
      expect(res.body.data.user.role).toBe('TESTER');
      expect(res.body.data.user.approvalStatus).toBe('PENDING');
      expect(res.body.data.token).toBeUndefined();
    }

    expect(await User.countDocuments({ role: 'ADMIN' })).toBe(0);

    // Concurrent one-time operational admin provisioning must allow exactly ONE winner
    const provisionResults = await Promise.allSettled([
      provisionInitialAdmin({ name: 'Init Admin A', email: 'init-a@test.dev', password: 'Password123!' }),
      provisionInitialAdmin({ name: 'Init Admin B', email: 'init-b@test.dev', password: 'Password123!' }),
      provisionInitialAdmin({ name: 'Init Admin C', email: 'init-c@test.dev', password: 'Password123!' }),
    ]);

    const fulfilled = provisionResults.filter((r) => r.status === 'fulfilled');
    const rejected = provisionResults.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(2);
    expect(await User.countDocuments({ role: 'ADMIN' })).toBe(1);

    const lockDoc = await Counter.findById(ADMIN_BOOTSTRAP_LOCK_ID).lean();
    expect(lockDoc.status).toBe('COMPLETED');
    expect(String(lockDoc.adminId)).toBe(String(fulfilled[0].value._id));

    // Existing admin blocks subsequent provisioning and administrative lock recovery
    await expect(
      provisionInitialAdmin({ name: 'Second Admin', email: 'init-d@test.dev', password: 'Password123!' })
    ).rejects.toMatchObject({ statusCode: 409 });
    await expect(recoverAbandonedBootstrapLock({ force: true })).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(await User.countDocuments({ role: 'ADMIN' })).toBe(1);
  });

  it('safely recovers bootstrap admin lock after crashes, duplicate emails, and expired leases without creating duplicate admins', async () => {
    // 1. Duplicate email failure releases lock cleanly so a valid retry succeeds
    await request(app).post('/api/auth/register').send({
      name: 'Existing Tester',
      email: 'taken@test.dev',
      password: 'Password123!',
    });

    await expect(
      provisionInitialAdmin({ name: 'Dup Admin', email: 'taken@test.dev', password: 'Password123!' })
    ).rejects.toMatchObject({ statusCode: 409 });
    expect(await Counter.findById(ADMIN_BOOTSTRAP_LOCK_ID)).toBeNull();

    // 2. Runtime failure inside User.create releases lock cleanly so retry succeeds
    const createSpy = vi.spyOn(User, 'create').mockRejectedValueOnce(new Error('Simulated DB write failure'));
    await expect(
      provisionInitialAdmin({ name: 'Crash Admin', email: 'crash@test.dev', password: 'Password123!' })
    ).rejects.toThrow('Simulated DB write failure');
    createSpy.mockRestore();
    expect(await Counter.findById(ADMIN_BOOTSTRAP_LOCK_ID)).toBeNull();

    // 3. Simulate hard process crash leaving an ACTIVE (unexpired) IN_PROGRESS lock: must block retries
    await Counter.create({
      _id: ADMIN_BOOTSTRAP_LOCK_ID,
      seq: 1,
      status: 'IN_PROGRESS',
      ownerId: 'active-worker-uuid',
      acquiredAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
    });

    await expect(
      provisionInitialAdmin({ name: 'Blocked Admin', email: 'blocked@test.dev', password: 'Password123!' })
    ).rejects.toMatchObject({ statusCode: 409 });
    await expect(recoverAbandonedBootstrapLock({ force: false })).rejects.toMatchObject({
      statusCode: 409,
    });

    // 4. Simulate expired (abandoned) lease after crash: concurrent retries reclaim safely with exactly ONE winner
    await Counter.updateOne(
      { _id: ADMIN_BOOTSTRAP_LOCK_ID },
      { $set: { expiresAt: new Date(Date.now() - 5000) } }
    );

    const recoveryRace = await Promise.allSettled([
      provisionInitialAdmin({ name: 'Recovered A', email: 'rec-a@test.dev', password: 'Password123!' }),
      provisionInitialAdmin({ name: 'Recovered B', email: 'rec-b@test.dev', password: 'Password123!' }),
      provisionInitialAdmin({ name: 'Recovered C', email: 'rec-c@test.dev', password: 'Password123!' }),
    ]);

    expect(recoveryRace.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(recoveryRace.filter((r) => r.status === 'rejected')).toHaveLength(2);
    expect(await User.countDocuments({ role: 'ADMIN' })).toBe(1);
  });

  it('supports explicit administrative recovery for legacy bootstrap locks only when zero admins exist', async () => {
    await Counter.create({ _id: ADMIN_BOOTSTRAP_LOCK_ID, seq: 1 });

    // Legacy lock without lease metadata must not be silently auto-deleted
    await expect(
      provisionInitialAdmin({ name: 'Legacy Admin', email: 'legacy-adm@test.dev', password: 'Password123!' })
    ).rejects.toMatchObject({ statusCode: 409 });

    // Explicit administrative recovery succeeds when zero admins exist
    const recovered = await recoverAbandonedBootstrapLock();
    expect(recovered).toEqual({ recovered: true, previousStatus: 'LEGACY' });

    const admin = await provisionInitialAdmin({
      name: 'Post Recovery Admin',
      email: 'post-rec@test.dev',
      password: 'Password123!',
    });
    expect(admin.role).toBe('ADMIN');
    expect(await User.countDocuments({ role: 'ADMIN' })).toBe(1);

    // Database-level partial unique index blocks a second bootstrap admin even on direct write
    await User.init();
    await expect(
      User.create({
        name: 'Duplicate Bootstrap',
        email: 'dup-boot@test.dev',
        password: 'Password123!',
        role: 'ADMIN',
        isBootstrapAdmin: true,
      })
    ).rejects.toMatchObject({ code: 11000 });

    // Legitimate admins created by an existing admin via POST /api/users remain allowed
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'post-rec@test.dev', password: 'Password123!' });
    const secondAdminRes = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${loginRes.body.data.token}`)
      .send({
        name: 'Second Legit Admin',
        email: 'second-admin@test.dev',
        password: 'Password123!',
        role: 'ADMIN',
      });
    expect(secondAdminRes.status).toBe(201);
    expect(await User.countDocuments({ role: 'ADMIN' })).toBe(2);
  });

  it('blocks unauthorized role changes by non-admin users', async () => {
    const { adminToken } = await createTestAdmin(app);
    const devCreated = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Dev One', email: 'dev1@test.dev', password: 'Password123!', role: 'DEVELOPER' });
    const testerCreated = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Tester One', email: 'tester1@test.dev', password: 'Password123!', role: 'TESTER' });

    const testerLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'tester1@test.dev', password: 'Password123!' });
    const devLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'dev1@test.dev', password: 'Password123!' });

    const testerEscalate = await request(app)
      .patch(`/api/users/${testerCreated.body.data.user._id}`)
      .set('Authorization', `Bearer ${testerLogin.body.data.token}`)
      .send({ role: 'ADMIN' });
    expect(testerEscalate.status).toBe(403);

    const devEscalate = await request(app)
      .patch(`/api/users/${devCreated.body.data.user._id}`)
      .set('Authorization', `Bearer ${devLogin.body.data.token}`)
      .send({ role: 'ADMIN' });
    expect(devEscalate.status).toBe(403);
  });

  it('enforces strict CSRF validation for cookie, mixed cookie+Bearer, missing Origin/Referer, and Bearer-only requests', async () => {
    const { adminToken, loginRes } = await createTestAdmin(app);
    const cookies = loginRes.headers['set-cookie'] || [];
    const tokenCookie = cookies.find((c) => c.startsWith('token='));
    const csrfCookie = cookies.find((c) => c.startsWith('csrf_token='));
    expect(tokenCookie).toBeTruthy();
    expect(csrfCookie).toBeTruthy();

    const csrfValue = csrfCookie.split(';')[0].split('=')[1];
    const cookieHeader = `${tokenCookie.split(';')[0]}; ${csrfCookie.split(';')[0]}`;
    const trustedOrigin = 'http://localhost:5000';

    // 1. Cookie + valid CSRF token + valid same-origin request succeeds
    const validSameOrigin = await request(app)
      .post('/api/projects')
      .set('Origin', trustedOrigin)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', csrfValue)
      .send({ name: 'Valid CSRF Project', projectKey: 'VCS' });
    expect(validSameOrigin.status).toBe(201);

    // 2. Cookie + valid CSRF token + valid Referer (no Origin) succeeds
    const validReferer = await request(app)
      .post('/api/projects')
      .set('Referer', `${trustedOrigin}/projects`)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', csrfValue)
      .send({ name: 'Valid Referer Project', projectKey: 'VRF' });
    expect(validReferer.status).toBe(201);

    // 3. Cookie + missing CSRF token fails
    const missingCsrf = await request(app)
      .post('/api/projects')
      .set('Origin', trustedOrigin)
      .set('Cookie', cookieHeader)
      .send({ name: 'No CSRF', projectKey: 'NCS' });
    expect(missingCsrf.status).toBe(403);
    expect(missingCsrf.body.message).toMatch(/CSRF/i);

    // 4. Cookie + invalid CSRF token (unequal length and equal length) fails
    const shortCsrf = await request(app)
      .post('/api/projects')
      .set('Origin', trustedOrigin)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', 'short-invalid')
      .send({ name: 'Short CSRF', projectKey: 'SCS' });
    expect(shortCsrf.status).toBe(403);

    const wrongEqualLenCsrf = await request(app)
      .post('/api/projects')
      .set('Origin', trustedOrigin)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', '0'.repeat(csrfValue.length))
      .send({ name: 'Wrong CSRF', projectKey: 'WCS' });
    expect(wrongEqualLenCsrf.status).toBe(403);

    // 5. Cookie + valid CSRF token + missing Origin AND Referer fails
    const missingOriginAndReferer = await request(app)
      .post('/api/projects')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', csrfValue)
      .send({ name: 'Missing Origin', projectKey: 'MOR' });
    expect(missingOriginAndReferer.status).toBe(403);
    expect(missingOriginAndReferer.body.message).toMatch(/Origin or Referer/i);

    // 6. Cookie + malformed Bearer header + missing Origin/Referer fails (CSRF must NOT be bypassed)
    const malformedBearerWithCookie = await request(app)
      .post('/api/projects')
      .set('Cookie', cookieHeader)
      .set('Authorization', 'Bearer ')
      .send({ name: 'Bypass Attempt', projectKey: 'BYP' });
    expect(malformedBearerWithCookie.status).toBe(403);

    // 7. Malformed Authorization header on GET must NOT fall back to auth cookie
    const malformedBearerGet = await request(app)
      .get('/api/auth/me')
      .set('Cookie', cookieHeader)
      .set('Authorization', 'Basic not-a-bearer-token');
    expect(malformedBearerGet.status).toBe(401);

    const emptyBearerGet = await request(app)
      .get('/api/auth/me')
      .set('Cookie', cookieHeader)
      .set('Authorization', 'Bearer   ');
    expect(emptyBearerGet.status).toBe(401);

    // 8. Cookie + valid Bearer header STILL requires CSRF when auth cookie is present
    const cookiePlusBearerNoCsrf = await request(app)
      .post('/api/projects')
      .set('Origin', trustedOrigin)
      .set('Cookie', cookieHeader)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Mixed No CSRF', projectKey: 'MNC' });
    expect(cookiePlusBearerNoCsrf.status).toBe(403);

    const cookiePlusBearerWithCsrf = await request(app)
      .post('/api/projects')
      .set('Origin', trustedOrigin)
      .set('Cookie', cookieHeader)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-CSRF-Token', csrfValue)
      .send({ name: 'Mixed Valid CSRF', projectKey: 'MVC' });
    expect(cookiePlusBearerWithCsrf.status).toBe(201);

    // 9. Bearer-only API request (no auth cookie) succeeds without CSRF cookie
    const bearerOnly = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Bearer API Project', projectKey: 'BAP' });
    expect(bearerOnly.status).toBe(201);

    // 10. Cross-origin requests (Origin, Referer, Origin: null, Sec-Fetch-Site) are rejected
    const evilOrigin = await request(app)
      .post('/api/projects')
      .set('Origin', 'https://evil-attacker.example')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', csrfValue)
      .send({ name: 'Evil Origin', projectKey: 'EVL' });
    expect(evilOrigin.status).toBe(403);

    const evilReferer = await request(app)
      .post('/api/projects')
      .set('Referer', 'https://evil-attacker.example/exploit.html')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', csrfValue)
      .send({ name: 'Evil Referer', projectKey: 'EVR' });
    expect(evilReferer.status).toBe(403);

    const nullOrigin = await request(app)
      .post('/api/projects')
      .set('Origin', 'null')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', csrfValue)
      .send({ name: 'Null Origin', projectKey: 'NUL' });
    expect(nullOrigin.status).toBe(403);

    const crossSiteFetch = await request(app)
      .post('/api/projects')
      .set('Origin', trustedOrigin)
      .set('Sec-Fetch-Site', 'cross-site')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', csrfValue)
      .send({ name: 'Cross Site', projectKey: 'XST' });
    expect(crossSiteFetch.status).toBe(403);
  });

  it('rejects attacker-controlled Host and spoofed X-Forwarded-Proto from expanding trusted origins', async () => {
    const prodApp = createApp({
      nodeEnv: 'production',
      serveClient: false,
      trustProxy: 1,
      trustedOrigins: ['https://bugtrack.onrender.com'],
    });

    const { adminToken, loginRes } = await createTestAdmin(prodApp, {
      email: 'origin-admin@test.dev',
    });
    const cookies = loginRes.headers['set-cookie'] || [];
    const tokenCookie = cookies.find((c) => c.startsWith('token='));
    const csrfCookie = cookies.find((c) => c.startsWith('csrf_token='));
    const csrfValue = csrfCookie.split(';')[0].split('=')[1];
    const cookieHeader = `${tokenCookie.split(';')[0]}; ${csrfCookie.split(';')[0]}`;

    // Configured frontend origin succeeds
    const allowedOriginRes = await request(prodApp)
      .post('/api/projects')
      .set('Origin', 'https://bugtrack.onrender.com')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', csrfValue)
      .send({ name: 'Trusted Prod', projectKey: 'TPR' });
    expect(allowedOriginRes.status).toBe(201);
    expect(allowedOriginRes.headers['access-control-allow-origin']).toBe(
      'https://bugtrack.onrender.com'
    );

    // Attacker-controlled Host matching Origin must NOT expand trusted origins
    const spoofedHostRes = await request(prodApp)
      .post('/api/projects')
      .set('Host', 'attacker.evil.example')
      .set('Origin', 'https://attacker.evil.example')
      .set('X-Forwarded-Proto', 'https')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', csrfValue)
      .send({ name: 'Spoofed Host', projectKey: 'SPH' });
    expect(spoofedHostRes.status).toBe(403);
    expect(spoofedHostRes.headers['access-control-allow-origin']).toBeUndefined();

    // Spoofed X-Forwarded-Proto downgrade (http:// instead of configured https://) fails
    const spoofedProtoRes = await request(prodApp)
      .post('/api/projects')
      .set('Host', 'bugtrack.onrender.com')
      .set('X-Forwarded-Proto', 'http')
      .set('Origin', 'http://bugtrack.onrender.com')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', csrfValue)
      .send({ name: 'Spoofed Proto', projectKey: 'SPP' });
    expect(spoofedProtoRes.status).toBe(403);
    expect(spoofedProtoRes.headers['access-control-allow-origin']).toBeUndefined();

    // Unconfigured origin fails even with valid Bearer token
    const unconfiguredOriginRes = await request(prodApp)
      .post('/api/projects')
      .set('Origin', 'https://unconfigured.example')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Unconfigured Origin', projectKey: 'UNC' });
    expect(unconfiguredOriginRes.status).toBe(403);
    expect(unconfiguredOriginRes.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('aligns auth cookie Max-Age with JWT_EXPIRES_IN and ignores spoofed X-Forwarded-Proto when trust proxy is disabled', async () => {
    process.env.JWT_EXPIRES_IN = '2h';
    expect(parseExpiryToMs('2h')).toBe(7200 * 1000);

    const directApp = createApp({ nodeEnv: 'production', serveClient: false, trustProxy: false });
    await provisionInitialAdmin({ name: 'Cookie Admin', email: 'cookie@test.dev', password: 'Password123!' });

    const res = await request(directApp)
      .post('/api/auth/login')
      .set('X-Forwarded-Proto', 'https')
      .send({ email: 'cookie@test.dev', password: 'Password123!' });

    expect(res.status).toBe(200);
    const tokenCookie = (res.headers['set-cookie'] || []).find((c) => c.startsWith('token='));
    expect(tokenCookie).toContain('Max-Age=7200');
    expect(tokenCookie).toContain('HttpOnly');
    expect(tokenCookie).toContain('SameSite=Lax');
    // Untrusted X-Forwarded-Proto must not make req.secure true when trustProxy is false
    expect(tokenCookie).not.toContain('Secure');
  });

  it('enforces 72-byte password cap while preserving backward compatibility with bcrypt cost-10 hashes', async () => {
    const longPassword = 'A'.repeat(73);
    const tooLong = await request(app).post('/api/auth/register').send({
      name: 'Long Pass',
      email: 'long@test.dev',
      password: longPassword,
    });
    expect(tooLong.status).toBe(400);

    // Legacy cost-10 hash stored directly in DB still authenticates cleanly
    const legacyHash = await bcrypt.hash('LegacyPass123!', 10);
    await User.collection.insertOne({
      name: 'Legacy User',
      email: 'legacy@test.dev',
      password: legacyHash,
      role: 'TESTER',
      isActive: true,
      approvalStatus: 'APPROVED',
      tokenVersion: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'legacy@test.dev', password: 'LegacyPass123!' });
    expect(loginRes.status).toBe(200);
  });

  it('enforces strict analytics isolation across multiple projects and hides colleague emails from non-admins', async () => {
    const { adminToken } = await createTestAdmin(app);

    const testerA = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Tester A', email: 'ta@iso.dev', password: 'Password123!', role: 'TESTER' });
    const devA = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Dev A', email: 'da@iso.dev', password: 'Password123!', role: 'DEVELOPER' });
    const devB = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Dev B', email: 'db@iso.dev', password: 'Password123!', role: 'DEVELOPER' });

    const projA = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Project Alpha', projectKey: 'ALP', members: [testerA.body.data.user._id, devA.body.data.user._id] });
    const projB = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Project Beta Secret', projectKey: 'BET', members: [devB.body.data.user._id] });

    const bugA = await request(app)
      .post('/api/bugs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Alpha issue one',
        description: 'Alpha bug description text.',
        project: projA.body.data.project._id,
        affectedModule: 'Alpha',
        reproductionSteps: '1. Reproduce Alpha.',
        expectedResult: 'Works.',
        actualResult: 'Fails.',
        severity: 'High',
      });
    await request(app)
      .patch(`/api/bugs/${bugA.body.data.bug._id}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assignedTo: devA.body.data.user._id });

    const bugB = await request(app)
      .post('/api/bugs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Beta confidential outage',
        description: 'Beta bug description text.',
        project: projB.body.data.project._id,
        affectedModule: 'Beta',
        reproductionSteps: '1. Reproduce Beta.',
        expectedResult: 'Works.',
        actualResult: 'Fails.',
        severity: 'Critical',
      });
    await request(app)
      .patch(`/api/bugs/${bugB.body.data.bug._id}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assignedTo: devB.body.data.user._id });

    const testerALogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ta@iso.dev', password: 'Password123!' });
    const testerAToken = testerALogin.body.data.token;

    // Tester A dashboard analytics must include ONLY Project Alpha (1 project, 1 bug, 0 critical)
    const dashA = await request(app)
      .get('/api/analytics/dashboard')
      .set('Authorization', `Bearer ${testerAToken}`);
    expect(dashA.status).toBe(200);
    expect(dashA.body.data.summary.totalProjects).toBe(1);
    expect(dashA.body.data.summary.totalBugs).toBe(1);
    expect(dashA.body.data.summary.criticalBugs).toBe(0);
    expect(dashA.body.data.charts.byProject.map((p) => p.projectKey)).toEqual(['ALP']);
    expect(dashA.body.data.charts.developerOverview).toHaveLength(1);
    expect(dashA.body.data.charts.developerOverview[0].email).toBeUndefined();

    // Non-admin user directory, bug detail, comments, and project details omit colleague emails
    const usersA = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${testerAToken}`);
    expect(usersA.body.data.users.every((u) => u.email === undefined)).toBe(true);

    const bugDetailA = await request(app)
      .get(`/api/bugs/${bugA.body.data.bug._id}`)
      .set('Authorization', `Bearer ${testerAToken}`);
    expect(bugDetailA.body.data.bug.reportedBy.email).toBeUndefined();
    expect(bugDetailA.body.data.bug.assignedTo.email).toBeUndefined();

    const projDetailA = await request(app)
      .get(`/api/projects/${projA.body.data.project._id}`)
      .set('Authorization', `Bearer ${testerAToken}`);
    expect(projDetailA.body.data.project.members.every((m) => m.email === undefined)).toBe(true);

    const commentRes = await request(app)
      .post(`/api/bugs/${bugA.body.data.bug._id}/comments`)
      .set('Authorization', `Bearer ${testerAToken}`)
      .send({ message: 'Checking privacy minimization' });
    expect(commentRes.body.data.comment.author.email).toBeUndefined();
  });

  it('rejects pending, rejected, and inactive users from project membership on create and update', async () => {
    const { adminToken } = await createTestAdmin(app);

    const pendingReg = await request(app).post('/api/auth/register').send({
      name: 'Pending Person',
      email: 'pending-mem@test.dev',
      password: 'Password123!',
    });
    const pendingId = pendingReg.body.data.user._id;

    const inactiveUser = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Inactive Dev', email: 'inact-mem@test.dev', password: 'Password123!', role: 'DEVELOPER' });
    const inactiveId = inactiveUser.body.data.user._id;
    await request(app)
      .patch(`/api/users/${inactiveId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });

    const createWithPending = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Bad Members', projectKey: 'BAD', members: [pendingId] });
    expect(createWithPending.status).toBe(400);

    const validProj = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Valid Project', projectKey: 'VAL' });
    expect(validProj.status).toBe(201);

    const updateWithInactive = await request(app)
      .patch(`/api/projects/${validProj.body.data.project._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ members: [inactiveId] });
    expect(updateWithInactive.status).toBe(400);
  });

  it('throttles repeated failed logins per IP+account without locking out other accounts', async () => {
    process.env.TEST_ENFORCE_AUTH_RATE_LIMIT = 'true';
    process.env.LOGIN_RATE_LIMIT_MAX = '2';

    const limitedApp = createApp({ nodeEnv: 'test', serveClient: false });
    await createTestAdmin(limitedApp, { email: 'victim@rate.dev' });

    const r1 = await request(limitedApp)
      .post('/api/auth/login')
      .send({ email: 'victim@rate.dev', password: 'WrongPassword!' });
    const r2 = await request(limitedApp)
      .post('/api/auth/login')
      .send({ email: 'victim@rate.dev', password: 'WrongPassword!' });
    const r3 = await request(limitedApp)
      .post('/api/auth/login')
      .send({ email: 'victim@rate.dev', password: 'WrongPassword!' });

    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(429);

    // Different account from same IP is not locked out by victim's failed attempts
    const otherAttempt = await request(limitedApp)
      .post('/api/auth/login')
      .send({ email: 'other@rate.dev', password: 'WrongPassword!' });
    expect(otherAttempt.status).toBe(401);
  });

  it('rejects path traversal, separators, null bytes, and absolute paths in storage resolver', () => {
    const unsafeKeys = [
      '../secret.txt',
      '..\\secret.txt',
      '/etc/passwd',
      'C:\\Windows\\win.ini',
      'nested/file.png',
      'bad\0name.png',
      '..',
      '.',
      '',
    ];

    for (const key of unsafeKeys) {
      expect(() => fileStorage.resolveSafePath(key)).toThrow();
    }

    const safeResolved = fileStorage.resolveSafePath('1700000000000-abcdef123456.png');
    expect(safeResolved).toContain('1700000000000-abcdef123456.png');
  });
});
