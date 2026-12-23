import mongoose from 'mongoose';
import { Bug, BUG_PRIORITIES, BUG_SEVERITIES, BUG_STATUSES } from '../models/Bug.js';
import { AIAnalysis } from '../models/AIAnalysis.js';
import { Comment } from '../models/Comment.js';
import { Activity } from '../models/Activity.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { fileStorage } from '../utils/storage.js';
import {
  assignBugSchema,
  createBugSchema,
  updateBugSchema,
  updateBugStatusSchema,
} from '../validators/bugValidator.js';
import {
  assertBugAccess,
  assignBugDeveloper,
  createBugReport,
  getAccessibleProjectIds,
  transitionBugStatus,
} from '../services/bugService.js';
import { findRelatedBugs } from '../services/duplicateService.js';
import { getBugActivities, recordActivity } from '../services/activityService.js';

export const listBugs = asyncHandler(async (req, res) => {
  const filter = {};
  const accessibleProjectIds = await getAccessibleProjectIds(req.user);

  if (accessibleProjectIds !== null) {
    filter.$or = [
      { project: { $in: accessibleProjectIds } },
      { reportedBy: req.user._id },
      { assignedTo: req.user._id },
    ];
  }

  if (typeof req.query.project === 'string' && req.query.project) {
    if (!mongoose.Types.ObjectId.isValid(req.query.project)) {
      throw new ApiError(400, 'Invalid project filter ID');
    }
    if (
      accessibleProjectIds !== null &&
      !accessibleProjectIds.some((id) => id.toString() === req.query.project)
    ) {
      return res.status(200).json({
        success: true,
        data: { bugs: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } },
      });
    }
    filter.project = req.query.project;
  }

  // Validate query params against strict string enums to prevent NoSQL operator injection
  if (typeof req.query.status === 'string' && BUG_STATUSES.includes(req.query.status)) {
    filter.status = req.query.status;
  }
  if (typeof req.query.severity === 'string' && BUG_SEVERITIES.includes(req.query.severity)) {
    filter.severity = req.query.severity;
  }
  if (typeof req.query.priority === 'string' && BUG_PRIORITIES.includes(req.query.priority)) {
    filter.priority = req.query.priority;
  }
  if (typeof req.query.assignedTo === 'string' && req.query.assignedTo) {
    if (req.query.assignedTo === 'unassigned') {
      filter.assignedTo = null;
    } else if (mongoose.Types.ObjectId.isValid(req.query.assignedTo)) {
      filter.assignedTo = req.query.assignedTo;
    }
  }
  if (req.query.mine === 'true') {
    if (req.user.role === 'DEVELOPER') {
      filter.assignedTo = req.user._id;
    } else if (req.user.role === 'TESTER') {
      filter.reportedBy = req.user._id;
    }
  }

  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    const trimmed = req.query.search.trim().slice(0, 100);
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$and = filter.$and || [];
    filter.$and.push({
      $or: [
        { bugId: regex },
        { title: regex },
        { description: regex },
        { affectedModule: regex },
      ],
    });
  }

  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));
  const skip = (page - 1) * limit;

  const allowedSortFields = new Set(['createdAt', 'updatedAt', 'severity', 'priority', 'status', 'bugId']);
  const sortBy = allowedSortFields.has(req.query.sortBy) ? req.query.sortBy : 'createdAt';
  const sortOrder = req.query.sortOrder === 'asc' ? 1 : -1;

  const [bugs, total] = await Promise.all([
    Bug.find(filter)
      .populate('project', 'name projectKey')
      .populate('reportedBy', 'name email role')
      .populate('assignedTo', 'name email role')
      .sort({ [sortBy]: sortOrder })
      .skip(skip)
      .limit(limit)
      .lean(),
    Bug.countDocuments(filter),
  ]);

  const bugIds = bugs.map((b) => b._id);
  const completedAnalyses = await AIAnalysis.aggregate([
    { $match: { bug: { $in: bugIds }, analysisStatus: 'COMPLETED' } },
    { $group: { _id: '$bug', count: { $sum: 1 }, latestAt: { $max: '$createdAt' } } },
  ]);
  const analysisMap = new Map(completedAnalyses.map((a) => [a._id.toString(), a]));

  const enrichedBugs = bugs.map((b) => ({
    ...b,
    aiAnalysisCount: analysisMap.get(b._id.toString())?.count || 0,
    latestAiAnalysisAt: analysisMap.get(b._id.toString())?.latestAt || null,
  }));

  res.status(200).json({
    success: true,
    data: {
      bugs: enrichedBugs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    },
  });
});

export const createBug = asyncHandler(async (req, res) => {
  const payload = createBugSchema.parse(req.body);
  const bug = await createBugReport(payload, req.files || [], req.user);

  res.status(201).json({
    success: true,
    data: { bug },
  });
});

export const getBugById = asyncHandler(async (req, res) => {
  const bug = await assertBugAccess(req.params.id, req.user);
  const accessibleProjectIds = await getAccessibleProjectIds(req.user);

  const [relatedBugs, activities, latestAnalysis, analysisCount] = await Promise.all([
    findRelatedBugs(bug, accessibleProjectIds, 5),
    getBugActivities(bug._id, 40),
    AIAnalysis.findOne({ bug: bug._id, analysisStatus: 'COMPLETED' })
      .populate('requestedBy', 'name email role')
      .sort({ createdAt: -1 })
      .lean(),
    AIAnalysis.countDocuments({ bug: bug._id, analysisStatus: 'COMPLETED' }),
  ]);

  res.status(200).json({
    success: true,
    data: {
      bug,
      relatedBugs,
      activities,
      latestAnalysis,
      analysisCount,
    },
  });
});

export const updateBug = asyncHandler(async (req, res) => {
  const bug = await assertBugAccess(req.params.id, req.user);
  const data = updateBugSchema.parse(req.body);

  const userId = req.user._id.toString();
  const isReporter = bug.reportedBy?._id?.toString() === userId;
  const isAssignee = bug.assignedTo?._id?.toString() === userId;

  if (req.user.role === 'DEVELOPER') {
    if (!isAssignee) {
      throw new ApiError(403, 'Developers can only update bugs assigned to them');
    }
    const allowedDevKeys = new Set(['resolutionNotes']);
    const invalidKeys = Object.keys(data).filter((k) => !allowedDevKeys.has(k));
    if (invalidKeys.length > 0) {
      throw new ApiError(403, 'Developers can only update resolution notes on bug reports');
    }
  }

  if (req.user.role === 'TESTER') {
    if (!isReporter) {
      throw new ApiError(403, 'Testers can only edit bug reports they created');
    }
    if (data.priority !== undefined) {
      throw new ApiError(403, 'Only administrators can change bug priority');
    }
  }

  Object.assign(bug, data);
  await bug.save();

  await recordActivity({
    actor: req.user._id,
    bug: bug._id,
    project: bug.project._id,
    action: 'BUG_UPDATED',
    description: `${req.user.name} updated ${bug.bugId} (${Object.keys(data).join(', ')})`,
  });

  const updated = await assertBugAccess(bug._id, req.user);
  res.status(200).json({
    success: true,
    data: { bug: updated },
  });
});

export const updateBugStatus = asyncHandler(async (req, res) => {
  const payload = updateBugStatusSchema.parse(req.body);
  const bug = await transitionBugStatus(req.params.id, payload, req.user);

  res.status(200).json({
    success: true,
    data: { bug },
  });
});

export const assignBug = asyncHandler(async (req, res) => {
  const { assignedTo } = assignBugSchema.parse(req.body);
  const bug = await assignBugDeveloper(req.params.id, assignedTo, req.user);

  res.status(200).json({
    success: true,
    data: { bug },
  });
});

export const deleteBug = asyncHandler(async (req, res) => {
  const bug = await assertBugAccess(req.params.id, req.user);

  await Promise.all([
    ...(bug.screenshots || []).map((shot) => fileStorage.deleteFile(shot.storageKey)),
    Comment.deleteMany({ bug: bug._id }),
    AIAnalysis.deleteMany({ bug: bug._id }),
    Activity.deleteMany({ bug: bug._id }),
    bug.deleteOne(),
  ]);

  res.status(200).json({
    success: true,
    message: `Bug ${bug.bugId} deleted successfully`,
  });
});

export const getBugScreenshot = asyncHandler(async (req, res) => {
  const bug = await assertBugAccess(req.params.id, req.user);
  const screenshot = (bug.screenshots || []).find(
    (s) => s._id.toString() === req.params.screenshotId
  );

  if (!screenshot) {
    throw new ApiError(404, 'Screenshot not found');
  }

  const buffer = await fileStorage.readFileBuffer(screenshot.storageKey);
  res.setHeader('Content-Type', screenshot.mimeType);
  res.setHeader('Content-Disposition', `inline; filename="${screenshot.filename}"`);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.send(buffer);
});

export const getRelatedBugs = asyncHandler(async (req, res) => {
  const bug = await assertBugAccess(req.params.id, req.user);
  const accessibleProjectIds = await getAccessibleProjectIds(req.user);
  const relatedBugs = await findRelatedBugs(bug, accessibleProjectIds, 5);

  res.status(200).json({
    success: true,
    data: { relatedBugs },
  });
});
