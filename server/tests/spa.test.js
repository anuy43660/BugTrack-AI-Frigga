import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

let tempDist;
let prodApp;

beforeAll(() => {
  tempDist = fs.mkdtempSync(path.join(os.tmpdir(), 'bugtrack-dist-'));
  fs.writeFileSync(
    path.join(tempDist, 'index.html'),
    '<!doctype html><html><body><div id="root">BugTrack SPA</div></body></html>'
  );
  fs.mkdirSync(path.join(tempDist, 'assets'));
  fs.writeFileSync(path.join(tempDist, 'assets', 'app.js'), 'console.log("ok");');

  prodApp = createApp({
    nodeEnv: 'production',
    serveClient: true,
    clientDistDir: tempDist,
  });
});

afterAll(() => {
  if (tempDist) {
    fs.rmSync(tempDist, { recursive: true, force: true });
  }
});

describe('Single-Origin Production Serving & SPA Routing', () => {
  it('serves health JSON and returns JSON 404 for unknown /api routes', async () => {
    const health = await request(prodApp).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.headers['content-type']).toMatch(/application\/json/);
    expect(health.body.success).toBe(true);

    const unknownApi = await request(prodApp).get('/api/does-not-exist');
    expect(unknownApi.status).toBe(404);
    expect(unknownApi.headers['content-type']).toMatch(/application\/json/);
    expect(unknownApi.body.success).toBe(false);
  });

  it('serves built React index.html on direct navigation to SPA routes and serves static assets', async () => {
    const spaRoutes = ['/', '/login', '/dashboard', '/projects', '/bugs', '/analytics'];
    for (const route of spaRoutes) {
      const res = await request(prodApp).get(route);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/text\/html/);
      expect(res.text).toContain('BugTrack SPA');
    }

    const asset = await request(prodApp).get('/assets/app.js');
    expect(asset.status).toBe(200);
    expect(asset.text).toContain('console.log');
  });

  it('returns clear 503 JSON when frontend build is missing', async () => {
    const missingBuildApp = createApp({
      nodeEnv: 'production',
      serveClient: true,
      clientDistDir: path.join(os.tmpdir(), 'non-existent-bugtrack-dist-dir'),
    });

    const res = await request(missingBuildApp).get('/');
    expect(res.status).toBe(503);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body.message).toMatch(/Frontend build not found/i);
  });
});
