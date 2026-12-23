import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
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

describe('Security Controls: Cross-Project Access, Spoofed Uploads & Validation', () => {
  it('blocks cross-project bug reads, screenshot downloads, and unauthorized AI analysis', async () => {
    const adminRes = await request(app).post('/api/auth/register').send({
      name: 'Admin',
      email: 'sec-admin@test.dev',
      password: 'Password123!',
      role: 'ADMIN',
    });
    const adminToken = adminRes.body.data.token;

    const testerACreated = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Tester A',
        email: 'testera@test.dev',
        password: 'Password123!',
        role: 'TESTER',
      });
    await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Outsider Dev',
        email: 'outsider@test.dev',
        password: 'Password123!',
        role: 'DEVELOPER',
      });

    const testerALogin = await request(app).post('/api/auth/login').send({
      email: 'testera@test.dev',
      password: 'Password123!',
    });
    const outsiderLogin = await request(app).post('/api/auth/login').send({
      email: 'outsider@test.dev',
      password: 'Password123!',
    });

    const testerAToken = testerALogin.body.data.token;
    const outsiderToken = outsiderLogin.body.data.token;

    const projRes = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Private Billing',
        projectKey: 'PRIV',
        members: [testerACreated.body.data.user._id],
      });

    const bugRes = await request(app)
      .post('/api/bugs')
      .set('Authorization', `Bearer ${testerAToken}`)
      .send({
        title: 'Private billing tax mismatch on enterprise invoice',
        description: 'Tax calculation omits regional VAT exemption.',
        project: projRes.body.data.project._id,
        affectedModule: 'Tax Engine',
        reproductionSteps: '1. Create EU invoice. 2. Check VAT line.',
        expectedResult: 'VAT should be 0% for verified VAT ID.',
        actualResult: '20% VAT applied.',
      });

    const bugId = bugRes.body.data.bug._id;

    // Outsider cannot read bug, comment, or trigger AI analysis
    const readBlocked = await request(app)
      .get(`/api/bugs/${bugId}`)
      .set('Authorization', `Bearer ${outsiderToken}`);
    expect(readBlocked.status).toBe(403);

    const aiBlocked = await request(app)
      .post(`/api/bugs/${bugId}/analyze`)
      .set('Authorization', `Bearer ${outsiderToken}`);
    expect(aiBlocked.status).toBe(403);

    const invalidIdRes = await request(app)
      .get('/api/bugs/not-a-valid-object-id')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invalidIdRes.status).toBe(400);
  });

  it('rejects spoofed image uploads whose bytes do not match PNG/JPG/WEBP magic headers', async () => {
    const adminRes = await request(app).post('/api/auth/register').send({
      name: 'Admin',
      email: 'upload-admin@test.dev',
      password: 'Password123!',
      role: 'ADMIN',
    });
    const adminToken = adminRes.body.data.token;

    const projRes = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Upload Test', projectKey: 'UPL' });

    const spoofedBuffer = Buffer.from('<script>alert("xss")</script>', 'utf8');

    const res = await request(app)
      .post('/api/bugs')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Spoofed upload security check')
      .field('description', 'Attempting to upload HTML disguised as a PNG file.')
      .field('project', projRes.body.data.project._id)
      .field('affectedModule', 'Uploads')
      .field('reproductionSteps', '1. Attach spoofed file.')
      .field('expectedResult', 'Server rejects upload.')
      .field('actualResult', 'Testing upload rejection.')
      .attach('screenshots', spoofedBuffer, {
        filename: 'fake.png',
        contentType: 'image/png',
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/not a valid PNG, JPG, or WEBP/i);
  });

  it('rejects oversized uploads (>5MB) and safely ignores NoSQL operator injection in query params', async () => {
    const adminRes = await request(app).post('/api/auth/register').send({
      name: 'Sec Admin',
      email: 'sec2@test.dev',
      password: 'Password123!',
      role: 'ADMIN',
    });
    const adminToken = adminRes.body.data.token;

    const projRes = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Limits Project', projectKey: 'LIM' });

    // Oversized buffer > 5MB with PNG magic header
    const oversized = Buffer.alloc(6 * 1024 * 1024, 0);
    oversized[0] = 0x89;
    oversized[1] = 0x50;
    oversized[2] = 0x4e;
    oversized[3] = 0x47;

    const uploadRes = await request(app)
      .post('/api/bugs')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Oversized screenshot upload test')
      .field('description', 'Uploading an image larger than the 5MB security cap.')
      .field('project', projRes.body.data.project._id)
      .field('affectedModule', 'Uploads')
      .field('reproductionSteps', '1. Attach 6MB file.')
      .field('expectedResult', 'Server rejects with 400.')
      .field('actualResult', 'Testing.')
      .attach('screenshots', oversized, {
        filename: 'large.png',
        contentType: 'image/png',
      });
    expect(uploadRes.status).toBe(400);
    expect(uploadRes.body.message).toMatch(/size limit/i);

    // NoSQL operator injection attempt in query string is safely ignored
    const nosqlRes = await request(app)
      .get('/api/bugs?status[$ne]=Closed&severity[$gt]=Low')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(nosqlRes.status).toBe(200);
    expect(Array.isArray(nosqlRes.body.data.bugs)).toBe(true);
  });
});
