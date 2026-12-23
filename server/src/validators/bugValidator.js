import { z } from 'zod';
import { BUG_PRIORITIES, BUG_SEVERITIES, BUG_STATUSES } from '../models/Bug.js';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const createBugSchema = z.object({
  title: z.string().trim().min(4, 'Bug title must be at least 4 characters').max(180),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(5000),
  project: z.string().regex(objectIdRegex, 'Valid project ID is required'),
  affectedModule: z.string().trim().min(2, 'Affected module is required').max(120),
  reproductionSteps: z.string().trim().min(5, 'Steps to reproduce are required').max(4000),
  expectedResult: z.string().trim().min(3, 'Expected result is required').max(2000),
  actualResult: z.string().trim().min(3, 'Actual result is required').max(2000),
  severity: z.enum(BUG_SEVERITIES).optional().default('Medium'),
  priority: z.enum(BUG_PRIORITIES).optional(),
  browser: z.string().trim().max(100).optional().default(''),
  operatingSystem: z.string().trim().max(100).optional().default(''),
  environment: z.string().trim().max(80).optional().default('Staging'),
  consoleLogs: z.string().max(12000).optional().default(''),
  apiErrorDetails: z.string().max(12000).optional().default(''),
});

export const updateBugSchema = z.object({
  title: z.string().trim().min(4).max(180).optional(),
  description: z.string().trim().min(10).max(5000).optional(),
  affectedModule: z.string().trim().min(2).max(120).optional(),
  reproductionSteps: z.string().trim().min(5).max(4000).optional(),
  expectedResult: z.string().trim().min(3).max(2000).optional(),
  actualResult: z.string().trim().min(3).max(2000).optional(),
  severity: z.enum(BUG_SEVERITIES).optional(),
  priority: z.enum(BUG_PRIORITIES).optional(),
  browser: z.string().trim().max(100).optional(),
  operatingSystem: z.string().trim().max(100).optional(),
  environment: z.string().trim().max(80).optional(),
  consoleLogs: z.string().max(12000).optional(),
  apiErrorDetails: z.string().max(12000).optional(),
  resolutionNotes: z.string().max(4000).optional(),
});

export const updateBugStatusSchema = z.object({
  status: z.enum(BUG_STATUSES),
  resolutionNotes: z.string().trim().max(4000).optional(),
  note: z.string().trim().max(500).optional(),
});

export const assignBugSchema = z.object({
  assignedTo: z.string().regex(objectIdRegex, 'Valid developer user ID is required'),
});

export const createCommentSchema = z.object({
  message: z.string().trim().min(1, 'Comment cannot be empty').max(3000),
});
