import dns from 'dns';
import mongoose from 'mongoose';
import { env } from './env.js';

let memoryServer = null;

function ensureSrvDnsResolver(uri) {
  if (!uri || !uri.startsWith('mongodb+srv://')) {
    return;
  }
  // Avoid Node c-ares loopback-only DNS failure on Windows hosts
  const servers = dns.getServers();
  if (servers.length > 0 && servers.every((s) => s === '127.0.0.1' || s === '::1')) {
    dns.setServers(['1.1.1.1', '8.8.8.8']);
  }
}

export async function connectDatabase(uriOverride) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  let uri = uriOverride || env.mongodbUri;

  // Allow explicit in-memory MongoDB only outside production for local demos and tests
  if (!uriOverride && env.useInMemoryDb && env.nodeEnv !== 'production') {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri();
  }

  ensureSrvDnsResolver(uri);

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 20000,
  });

  return mongoose.connection;
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
