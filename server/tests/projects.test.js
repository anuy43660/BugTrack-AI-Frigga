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

describe('Project CRUD, Archiving & Membership Access Control', () => {
  it('supports create, read, update, archive, membership enforcement, and safe delete', async () => {
    const adminRes = await request(app).post('/api/auth/register').send({
      name: 'Project Admin',
      email: 'padmin@test.dev',
      password: 'Password123!',
      role: 'ADMIN',
    });
    const adminToken = adminRes.body.data.token;

    const memberRes = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Member Tester',
        email: 'member@test.dev',
        password: 'Password123!',
        role: 'TESTER',
      });
    await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Outsider Tester',
        email: 'outsider@test.dev',
        password: 'Password123!',
        role: 'TESTER',
      });

    const memberLogin = await request(app).post('/api/auth/login').send({
      email: 'member@test.dev',
      password: 'Password123!',
    });
    const outsiderLogin = await request(app).post('/api/auth/login').send({
      email: 'outsider@test.dev',
      password: 'Password123!',
    });

    const memberToken = memberLogin.body.data.token;
    const outsiderToken = outsiderLogin.body.data.token;

    // Create project
    const createRes = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Payments Engine',
        description: 'Checkout and billing APIs',
        projectKey: 'PAY',
        members: [memberRes.body.data.user._id],
      });
    expect(createRes.status).toBe(201);
    const projectId = createRes.body.data.project._id;

    // Duplicate project key rejected
    const dupRes = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Duplicate Pay', projectKey: 'PAY' });
    expect(dupRes.status).toBe(409);

    // Member can read; outsider receives 403
    const memberRead = await request(app)
      .get(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${memberToken}`);
    expect(memberRead.status).toBe(200);

    const outsiderRead = await request(app)
      .get(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${outsiderToken}`);
    expect(outsiderRead.status).toBe(403);

    // Update and archive project
    const updateRes = await request(app)
      .patch(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ description: 'Updated billing description', status: 'ARCHIVED' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.project.status).toBe('ARCHIVED');

    // Reporting a bug on archived project is blocked
    const archivedBugRes = await request(app)
      .post('/api/bugs')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({
        title: 'Bug on archived project',
        description: 'Should not be permitted on archived projects.',
        project: projectId,
        affectedModule: 'Billing',
        reproductionSteps: '1. Submit bug.',
        expectedResult: 'Rejected.',
        actualResult: 'Testing.',
      });
    expect(archivedBugRes.status).toBe(400);

    // Empty project deletes cleanly
    const delRes = await request(app)
      .delete(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.deleted).toBe(true);
  });
});
