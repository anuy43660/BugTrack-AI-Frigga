import { connectDatabase, disconnectDatabase } from '../config/database.js';
import {
  provisionInitialAdmin,
  recoverAbandonedBootstrapLock,
} from '../services/bootstrapAdminService.js';

async function run() {
  const args = process.argv.slice(2);
  const recoverMode = args.includes('--recover-lock');
  const forceMode = args.includes('--force');

  if (recoverMode) {
    await connectDatabase();
    const result = await recoverAbandonedBootstrapLock({ force: forceMode });
    if (result.recovered) {
      console.log(`Recovered abandoned bootstrap admin lock (previous status: ${result.previousStatus}).`);
    } else {
      console.log('No bootstrap admin lock found to recover.');
    }
    await disconnectDatabase();
    return;
  }

  const positional = args.filter((arg) => !arg.startsWith('--'));
  const name = process.env.BOOTSTRAP_ADMIN_NAME || positional[0];
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL || positional[1];
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD || positional[2];

  if (!name || !email || !password) {
    console.error(
      'Usage: BOOTSTRAP_ADMIN_NAME="..." BOOTSTRAP_ADMIN_EMAIL="..." BOOTSTRAP_ADMIN_PASSWORD="..." npm run provision:admin'
    );
    console.error('Recovery: npm run provision:admin -- --recover-lock [--force]');
    process.exit(1);
  }

  await connectDatabase();
  const admin = await provisionInitialAdmin({ name, email, password });
  console.log(`Initial administrator provisioned: ${admin.name} (${admin.role})`);
  await disconnectDatabase();
}

const isDirectExecution = process.argv[1] && process.argv[1].endsWith('provisionAdmin.js');
if (isDirectExecution) {
  run().catch(async (err) => {
    console.error('Admin provisioning failed:', err.message);
    await disconnectDatabase().catch(() => {});
    process.exit(1);
  });
}
