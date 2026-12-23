import { z } from 'zod';
import { PROJECT_STATUSES } from '../models/Project.js';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const createProjectSchema = z.object({
  name: z.string().trim().min(2, 'Project name must be at least 2 characters').max(100),
  description: z.string().trim().max(1000).optional().default(''),
  projectKey: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^[A-Z][A-Z0-9_-]{1,15}$/,
      'Project key must start with a letter and contain 2-16 uppercase letters, numbers, _ or -'
    ),
  members: z.array(z.string().regex(objectIdRegex, 'Invalid member ID')).optional().default([]),
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(1000).optional(),
  members: z.array(z.string().regex(objectIdRegex, 'Invalid member ID')).optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
});
