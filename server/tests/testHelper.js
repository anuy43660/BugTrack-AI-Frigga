import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { fileStorage } from '../src/utils/storage.js';
import { provisionInitialAdmin } from '../src/services/bootstrapAdminService.js';

let mongod;
let originalUploadBaseDir;
let tempUploadDir;

export async function setupTestDb(appOptions = {}) {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test_jwt_secret_minimum_32_characters_long';

  // Isolate test uploads into a temporary directory so server/uploads stays clean
  originalUploadBaseDir = fileStorage.baseDir;
  tempUploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bugtrack-test-uploads-'));
  fileStorage.baseDir = tempUploadDir;

  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  return createApp(appOptions);
}

export async function clearTestDb() {
  const collections = mongoose.connection.collections;
  await Promise.all(Object.values(collections).map((c) => c.deleteMany({})));
}

export async function teardownTestDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (mongod) {
    await mongod.stop();
  }
  if (tempUploadDir) {
    await fs.rm(tempUploadDir, { recursive: true, force: true });
    tempUploadDir = null;
  }
  if (originalUploadBaseDir) {
    fileStorage.baseDir = originalUploadBaseDir;
  }
}

export async function createTestAdmin(
  app,
  { name = 'Workspace Admin', email = 'admin@test.dev', password = 'Password123!' } = {}
) {
  const admin = await provisionInitialAdmin({ name, email, password });
  const loginRes = await request(app).post('/api/auth/login').send({ email, password });
  return {
    admin,
    adminToken: loginRes.body.data.token,
    loginRes,
  };
}

// Minimal valid 1x1 PNG buffer for upload and multimodal tests
export const SAMPLE_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);
