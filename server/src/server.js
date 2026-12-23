import { env, validateEnv } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { createApp } from './app.js';
import { seedSampleData } from './utils/seed.js';

async function startServer() {
  validateEnv();
  await connectDatabase();

  if (process.env.SEED_ON_BOOT === 'true' && env.nodeEnv !== 'production') {
    await seedSampleData();
  }

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`BugTrack AI server running on port ${env.port} (${env.nodeEnv})`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  process.on('unhandledRejection', (reason) => {
    const message = reason instanceof Error ? reason.message : String(reason);
    console.error('Unhandled promise rejection:', message);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
