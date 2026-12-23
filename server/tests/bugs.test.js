import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  clearTestDb,
  SAMPLE_PNG_BUFFER,
  setupTestDb,
  teardownTestDb,
} from './testHelper.js';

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

async function seedActorsAndProject() {
  const adminRes = await request(app).post('/api/auth/register').send({
    name: 'Admin User',
    email: 'admin@wf.dev',
    password: 'Password123!',
    role: 'ADMIN',
  });
  const adminToken = adminRes.body.data.token;

  const devCreated = await request(app)
    .post('/api/users')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      name: 'Dev User',
      email: 'dev@wf.dev',
      password: 'Password123!',
      role: 'DEVELOPER',
    });
  const testerCreated = await request(app)
    .post('/api/users')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      name: 'Tester User',
      email: 'tester@wf.dev',
      password: 'Password123!',
      role: 'TESTER',
    });

  const devLogin = await request(app).post('/api/auth/login').send({
    email: 'dev@wf.dev',
    password: 'Password123!',
  });
  const testerLogin = await request(app).post('/api/auth/login').send({
    email: 'tester@wf.dev',
    password: 'Password123!',
  });

  const devToken = devLogin.body.data.token;
  const testerToken = testerLogin.body.data.token;

  const projectRes = await request(app)
    .post('/api/projects')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      name: 'Core Platform',
      description: 'Main application backend and frontend',
      projectKey: 'CORE',
      members: [devCreated.body.data.user._id, testerCreated.body.data.user._id],
    });

  return {
    adminToken,
    devToken,
    testerToken,
    devUser: devCreated.body.data.user,
    project: projectRes.body.data.project,
  };
}

describe('Bug Lifecycle, Comments, Duplicate Detection & Uploads', () => {
  it('executes complete lifecycle: Create -> Assign -> In Progress -> Fixed -> Reopened -> In Progress -> Fixed -> Closed', async () => {
    const { adminToken, devToken, testerToken, devUser, project } = await seedActorsAndProject();

    // Tester creates bug with screenshot upload
    const createRes = await request(app)
      .post('/api/bugs')
      .set('Authorization', `Bearer ${testerToken}`)
      .field('title', 'Checkout button freezes when promo code is invalid')
      .field('description', 'Clicking apply with an expired promo code locks the checkout submit button indefinitely.')
      .field('project', project._id)
      .field('affectedModule', 'Checkout Form')
      .field('reproductionSteps', '1. Open checkout. 2. Enter EXPIRED10. 3. Click Apply.')
      .field('expectedResult', 'Error message appears and submit button remains usable.')
      .field('actualResult', 'Button stays in loading spinner forever.')
      .field('severity', 'High')
      .field('browser', 'Chrome 131')
      .field('operatingSystem', 'Windows 11')
      .field('consoleLogs', 'TypeError: Cannot read properties of undefined (reading discount)')
      .attach('screenshots', SAMPLE_PNG_BUFFER, {
        filename: 'checkout-bug.png',
        contentType: 'image/png',
      });

    expect(createRes.status).toBe(201);
    const bug = createRes.body.data.bug;
    expect(bug.bugId).toMatch(/^BUG-\d{4,}$/);
    expect(bug.status).toBe('New');
    expect(bug.screenshots).toHaveLength(1);

    // Authorized screenshot retrieval succeeds
    const shotRes = await request(app)
      .get(`/api/bugs/${bug._id}/screenshots/${bug.screenshots[0]._id}`)
      .set('Authorization', `Bearer ${devToken}`);
    expect(shotRes.status).toBe(200);
    expect(shotRes.headers['content-type']).toBe('image/png');

    // Reject invalid direct jump New -> Closed
    const invalidTransition = await request(app)
      .patch(`/api/bugs/${bug._id}/status`)
      .set('Authorization', `Bearer ${testerToken}`)
      .send({ status: 'Closed' });
    expect(invalidTransition.status).toBe(400);

    // Admin assigns developer -> moves to Assigned
    const assignRes = await request(app)
      .patch(`/api/bugs/${bug._id}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assignedTo: devUser._id });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.bug.status).toBe('Assigned');

    // Developer starts investigation -> In Progress
    const inProgressRes = await request(app)
      .patch(`/api/bugs/${bug._id}/status`)
      .set('Authorization', `Bearer ${devToken}`)
      .send({ status: 'In Progress' });
    expect(inProgressRes.status).toBe(200);
    expect(inProgressRes.body.data.bug.status).toBe('In Progress');

    // Developer adds comment
    const commentRes = await request(app)
      .post(`/api/bugs/${bug._id}/comments`)
      .set('Authorization', `Bearer ${devToken}`)
      .send({ message: 'Found missing finally block resetting isSubmitting state.' });
    expect(commentRes.status).toBe(201);

    // Developer marks Fixed with resolution notes
    const fixedRes = await request(app)
      .patch(`/api/bugs/${bug._id}/status`)
      .set('Authorization', `Bearer ${devToken}`)
      .send({
        status: 'Fixed',
        resolutionNotes: 'Wrapped promo validation in try/finally to reset loading state.',
      });
    expect(fixedRes.status).toBe(200);
    expect(fixedRes.body.data.bug.status).toBe('Fixed');
    expect(fixedRes.body.data.bug.resolutionNotes).toContain('try/finally');

    // Developer cannot close bug
    const devCloseForbidden = await request(app)
      .patch(`/api/bugs/${bug._id}/status`)
      .set('Authorization', `Bearer ${devToken}`)
      .send({ status: 'Closed' });
    expect(devCloseForbidden.status).toBe(403);

    // Tester reopens bug
    const reopenRes = await request(app)
      .patch(`/api/bugs/${bug._id}/status`)
      .set('Authorization', `Bearer ${testerToken}`)
      .send({ status: 'Reopened', note: 'Still freezes on slow network' });
    expect(reopenRes.status).toBe(200);
    expect(reopenRes.body.data.bug.status).toBe('Reopened');

    // Developer resumes and fixes again, Tester closes
    await request(app)
      .patch(`/api/bugs/${bug._id}/status`)
      .set('Authorization', `Bearer ${devToken}`)
      .send({ status: 'In Progress' });
    await request(app)
      .patch(`/api/bugs/${bug._id}/status`)
      .set('Authorization', `Bearer ${devToken}`)
      .send({ status: 'Fixed', resolutionNotes: 'Handled abort timeout too.' });
    const closeRes = await request(app)
      .patch(`/api/bugs/${bug._id}/status`)
      .set('Authorization', `Bearer ${testerToken}`)
      .send({ status: 'Closed' });
    expect(closeRes.status).toBe(200);
    expect(closeRes.body.data.bug.status).toBe('Closed');
    expect(closeRes.body.data.bug.verifiedBy).toBeTruthy();

    // Dashboard analytics reflect MongoDB state
    const analyticsRes = await request(app)
      .get('/api/analytics/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.summary.totalBugs).toBe(1);
    expect(analyticsRes.body.data.summary.closedBugs).toBe(1);
  });

  it('detects related duplicate bugs in same project and module', async () => {
    const { testerToken, project } = await seedActorsAndProject();

    const first = await request(app)
      .post('/api/bugs')
      .set('Authorization', `Bearer ${testerToken}`)
      .send({
        title: 'Checkout submit button freezes after invalid promo code',
        description: 'Entering an invalid promo code leaves checkout submit button disabled.',
        project: project._id,
        affectedModule: 'Checkout Form',
        reproductionSteps: '1. Go to checkout. 2. Enter bad promo.',
        expectedResult: 'Button stays clickable.',
        actualResult: 'Button freezes.',
        severity: 'High',
      });

    const second = await request(app)
      .post('/api/bugs')
      .set('Authorization', `Bearer ${testerToken}`)
      .send({
        title: 'Checkout button freezes when promo code is rejected',
        description: 'Checkout submit button stays disabled after promo code error response.',
        project: project._id,
        affectedModule: 'Checkout Form',
        reproductionSteps: '1. Open checkout. 2. Submit invalid promo code.',
        expectedResult: 'User can retry.',
        actualResult: 'Button remains frozen.',
        severity: 'High',
      });

    const detailRes = await request(app)
      .get(`/api/bugs/${second.body.data.bug._id}`)
      .set('Authorization', `Bearer ${testerToken}`);

    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.relatedBugs.length).toBeGreaterThan(0);
    expect(detailRes.body.data.relatedBugs[0].bugId).toBe(first.body.data.bug.bugId);
  });

  it('enforces role-specific bug editing permissions', async () => {
    const { adminToken, devToken, testerToken, devUser, project } = await seedActorsAndProject();

    const created = await request(app)
      .post('/api/bugs')
      .set('Authorization', `Bearer ${testerToken}`)
      .send({
        title: 'Initial bug title for edit test',
        description: 'Detailed description for role-based edit permission check.',
        project: project._id,
        affectedModule: 'Settings',
        reproductionSteps: '1. Open settings.',
        expectedResult: 'Saves profile.',
        actualResult: 'Does not save.',
        severity: 'Medium',
      });
    const bugId = created.body.data.bug._id;

    // Reporter can edit title/description, but cannot override priority
    const testerEdit = await request(app)
      .patch(`/api/bugs/${bugId}`)
      .set('Authorization', `Bearer ${testerToken}`)
      .send({ title: 'Updated bug title by reporter' });
    expect(testerEdit.status).toBe(200);
    expect(testerEdit.body.data.bug.title).toBe('Updated bug title by reporter');

    const testerPriorityBlocked = await request(app)
      .patch(`/api/bugs/${bugId}`)
      .set('Authorization', `Bearer ${testerToken}`)
      .send({ priority: 'P0' });
    expect(testerPriorityBlocked.status).toBe(403);

    // Admin assigns developer and overrides severity/priority
    await request(app)
      .patch(`/api/bugs/${bugId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assignedTo: devUser._id });
    const adminOverride = await request(app)
      .patch(`/api/bugs/${bugId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ severity: 'Critical', priority: 'P0' });
    expect(adminOverride.status).toBe(200);
    expect(adminOverride.body.data.bug.priority).toBe('P0');

    // Assigned developer can edit resolutionNotes, but not bug title
    const devTitleBlocked = await request(app)
      .patch(`/api/bugs/${bugId}`)
      .set('Authorization', `Bearer ${devToken}`)
      .send({ title: 'Dev attempting title edit' });
    expect(devTitleBlocked.status).toBe(403);

    const devNotesOk = await request(app)
      .patch(`/api/bugs/${bugId}`)
      .set('Authorization', `Bearer ${devToken}`)
      .send({ resolutionNotes: 'Added missing state setter.' });
    expect(devNotesOk.status).toBe(200);
    expect(devNotesOk.body.data.bug.resolutionNotes).toBe('Added missing state setter.');
  });
});
