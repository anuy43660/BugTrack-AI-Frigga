import crypto from 'crypto';
import { Counter } from '../models/Counter.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { adminCreateUserSchema } from '../validators/authValidator.js';

export const ADMIN_BOOTSTRAP_LOCK_ID = 'initialAdminBootstrapLock';
export const DEFAULT_BOOTSTRAP_LOCK_TTL_MS = 60_000;

async function acquireBootstrapLock({ ownerId, now, expiresAt }) {
  // Unique _id insert acts as an atomic single-document lock on standalone and replica-set MongoDB
  try {
    await Counter.create({
      _id: ADMIN_BOOTSTRAP_LOCK_ID,
      seq: 1,
      status: 'IN_PROGRESS',
      ownerId,
      acquiredAt: now,
      expiresAt,
    });
    return;
  } catch (err) {
    if (err?.code !== 11000) {
      throw err;
    }
  }

  // Never reclaim a lock if a legitimate administrator already exists
  if (await User.exists({ role: 'ADMIN' })) {
    throw new ApiError(
      409,
      'An administrator account already exists. Initial admin provisioning can only run once.'
    );
  }

  // Atomically reclaim an abandoned lock only when its lease has expired
  const reclaimed = await Counter.findOneAndUpdate(
    {
      _id: ADMIN_BOOTSTRAP_LOCK_ID,
      status: 'IN_PROGRESS',
      expiresAt: { $lte: now },
    },
    {
      $set: {
        ownerId,
        acquiredAt: now,
        expiresAt,
      },
      $inc: { seq: 1 },
    },
    { new: true }
  );

  if (reclaimed) {
    return;
  }

  const existingLock = await Counter.findById(ADMIN_BOOTSTRAP_LOCK_ID).lean();
  if (existingLock?.status === 'COMPLETED') {
    throw new ApiError(
      409,
      'Initial administrator provisioning has already been completed.'
    );
  }
  if (existingLock?.status === 'IN_PROGRESS') {
    throw new ApiError(
      409,
      'Initial administrator provisioning is currently in progress. Wait for the active lock lease to finish or expire before retrying.'
    );
  }

  throw new ApiError(
    409,
    'Bootstrap admin lock exists in a legacy or unrecognized state. Confirm no ADMIN account exists and run `npm run provision:admin -- --recover-lock` before retrying.'
  );
}

// Concurrency-safe one-time admin provisioning with lease-based crash recovery
export async function provisionInitialAdmin({ name, email, password }, options = {}) {
  const validated = adminCreateUserSchema.parse({ name, email, password, role: 'ADMIN' });

  const lockTtlMs = options.lockTtlMs ?? DEFAULT_BOOTSTRAP_LOCK_TTL_MS;
  if (!Number.isFinite(lockTtlMs) || lockTtlMs <= 0) {
    throw new ApiError(400, 'Invalid bootstrap lock TTL configuration');
  }

  const existingAdmin = await User.exists({ role: 'ADMIN' });
  if (existingAdmin) {
    throw new ApiError(
      409,
      'An administrator account already exists. Initial admin provisioning can only run once.'
    );
  }

  const ownerId = crypto.randomUUID();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + lockTtlMs);

  await acquireBootstrapLock({ ownerId, now, expiresAt });

  try {
    const adminReCheck = await User.exists({ role: 'ADMIN' });
    if (adminReCheck) {
      await Counter.updateOne(
        { _id: ADMIN_BOOTSTRAP_LOCK_ID, ownerId },
        { $set: { status: 'COMPLETED', completedAt: new Date() }, $unset: { expiresAt: '' } }
      ).catch(() => {});
      throw new ApiError(409, 'An administrator account already exists.');
    }

    const emailTaken = await User.exists({ email: validated.email });
    if (emailTaken) {
      throw new ApiError(409, 'A user with this email already exists.');
    }

    // Confirm this process still owns an unexpired lease immediately before creating the admin
    const leaseStillValid = await Counter.exists({
      _id: ADMIN_BOOTSTRAP_LOCK_ID,
      ownerId,
      status: 'IN_PROGRESS',
      expiresAt: { $gt: new Date() },
    });
    if (!leaseStillValid) {
      throw new ApiError(
        409,
        'Initial administrator provisioning lock lease expired before admin creation. Retry provisioning.'
      );
    }

    let admin;
    try {
      admin = await User.create({
        name: validated.name,
        email: validated.email,
        password: validated.password,
        role: 'ADMIN',
        isActive: true,
        approvalStatus: 'APPROVED',
        approvedAt: new Date(),
        isBootstrapAdmin: true,
      });
    } catch (createErr) {
      if (createErr?.code === 11000 && createErr?.keyPattern?.isBootstrapAdmin) {
        throw new ApiError(
          409,
          'An administrator account already exists. Initial admin provisioning can only run once.'
        );
      }
      throw createErr;
    }

    await Counter.updateOne(
      { _id: ADMIN_BOOTSTRAP_LOCK_ID, ownerId },
      {
        $set: {
          status: 'COMPLETED',
          completedAt: new Date(),
          adminId: admin._id,
        },
        $unset: { expiresAt: '' },
      }
    );

    return admin;
  } catch (err) {
    // Release only our own IN_PROGRESS lock if provisioning failed before any admin existed
    const stillNoAdmin = !(await User.exists({ role: 'ADMIN' }));
    if (stillNoAdmin) {
      await Counter.deleteOne({
        _id: ADMIN_BOOTSTRAP_LOCK_ID,
        ownerId,
        status: 'IN_PROGRESS',
      }).catch(() => {});
    }
    throw err;
  }
}

// Explicit administrative recovery for abandoned or legacy bootstrap locks when zero admins exist
export async function recoverAbandonedBootstrapLock({ force = false, now = new Date() } = {}) {
  const existingAdmin = await User.exists({ role: 'ADMIN' });
  if (existingAdmin) {
    throw new ApiError(
      409,
      'Cannot recover bootstrap lock because an administrator account already exists.'
    );
  }

  const lock = await Counter.findById(ADMIN_BOOTSTRAP_LOCK_ID).lean();
  if (!lock) {
    return { recovered: false, reason: 'no_lock' };
  }

  const isActiveLease =
    lock.status === 'IN_PROGRESS' &&
    lock.expiresAt instanceof Date &&
    lock.expiresAt.getTime() > now.getTime();

  if (isActiveLease && !force) {
    throw new ApiError(
      409,
      'Bootstrap lock lease is still active. Wait for expiry or pass --force after confirming no provisioning process is running.'
    );
  }

  const deleteFilter = { _id: ADMIN_BOOTSTRAP_LOCK_ID };
  if (lock.ownerId !== undefined) {
    deleteFilter.ownerId = lock.ownerId;
  }
  if (lock.status !== undefined) {
    deleteFilter.status = lock.status;
  }

  const deleted = await Counter.deleteOne(deleteFilter);
  return {
    recovered: deleted.deletedCount === 1,
    previousStatus: lock.status || 'LEGACY',
  };
}
