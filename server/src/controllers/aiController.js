import mongoose from 'mongoose';
import { AIAnalysis } from '../models/AIAnalysis.js';
import { Bug } from '../models/Bug.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { assertBugAccess, getAccessibleProjectIds } from '../services/bugService.js';
import { runBugAIAnalysis } from '../services/ai/bugAnalysisService.js';

export const analyzeBug = asyncHandler(async (req, res) => {
  const result = await runBugAIAnalysis(req.params.id, req.user);

  res.status(201).json({
    success: true,
    data: result,
  });
});

export const listBugAnalyses = asyncHandler(async (req, res) => {
  const bug = await assertBugAccess(req.params.id, req.user);

  const analyses = await AIAnalysis.find({ bug: bug._id })
    .populate('requestedBy', 'name email role')
    .sort({ createdAt: -1 })
    .lean();

  res.status(200).json({
    success: true,
    data: { analyses },
  });
});

export const getAnalysisById = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.analysisId)) {
    throw new ApiError(400, 'Invalid analysis ID');
  }

  const analysis = await AIAnalysis.findById(req.params.analysisId)
    .populate('requestedBy', 'name email role')
    .populate('bug', 'bugId title status severity project')
    .lean();

  if (!analysis) {
    throw new ApiError(404, 'AI analysis record not found');
  }

  // Enforce same authorization boundary as the underlying bug
  await assertBugAccess(analysis.bug._id, req.user);

  res.status(200).json({
    success: true,
    data: { analysis },
  });
});

export const listRecentAnalyses = asyncHandler(async (req, res) => {
  const accessibleProjectIds = await getAccessibleProjectIds(req.user);

  let bugFilter = {};
  if (accessibleProjectIds !== null) {
    bugFilter = {
      $or: [
        { project: { $in: accessibleProjectIds } },
        { reportedBy: req.user._id },
        { assignedTo: req.user._id },
      ],
    };
  }

  const accessibleBugs = await Bug.find(bugFilter).select('_id').lean();
  const accessibleBugIds = accessibleBugs.map((b) => b._id);

  const analyses = await AIAnalysis.find({ bug: { $in: accessibleBugIds } })
    .populate({
      path: 'bug',
      select: 'bugId title status severity priority project affectedModule',
      populate: { path: 'project', select: 'name projectKey' },
    })
    .populate('requestedBy', 'name email role')
    .sort({ createdAt: -1 })
    .limit(40)
    .lean();

  res.status(200).json({
    success: true,
    data: { analyses },
  });
});
