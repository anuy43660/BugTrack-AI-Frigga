import { z } from 'zod';
import { APPROVAL_STATUSES, USER_ROLES } from '../models/User.js';

// Bcrypt silently truncates input beyond 72 UTF-8 bytes
const passwordPolicy = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .refine(
    (val) => Buffer.byteLength(val, 'utf8') <= 72,
    'Password must not exceed 72 UTF-8 bytes'
  );

// Public registration always ignores client-supplied role values
export const publicRegisterSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
    email: z.string().trim().email('Valid email address is required').toLowerCase(),
    password: passwordPolicy,
  })
  .strip();

export const adminCreateUserSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  password: passwordPolicy,
  role: z.enum(USER_ROLES).optional(),
});

export const registerSchema = adminCreateUserSchema;

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  password: z
    .string()
    .min(1, 'Password is required')
    .refine(
      (val) => Buffer.byteLength(val, 'utf8') <= 72,
      'Invalid email or password'
    ),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  avatar: z.string().trim().max(300).optional(),
});

export const adminUpdateUserSchema = z.object({
  role: z.enum(USER_ROLES).optional(),
  isActive: z.boolean().optional(),
  approvalStatus: z.enum(APPROVAL_STATUSES).optional(),
});
