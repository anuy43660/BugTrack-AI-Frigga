import { Comment } from '../models/Comment.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { createCommentSchema } from '../validators/bugValidator.js';
import { assertBugAccess } from '../services/bugService.js';
import { recordActivity } from '../services/activityService.js';

export const listComments = asyncHandler(async (req, res) => {
  const bug = await assertBugAccess(req.params.id, req.user);

  const comments = await Comment.find({ bug: bug._id })
    .populate('author', 'name email role')
    .sort({ createdAt: 1 })
    .lean();

  res.status(200).json({
    success: true,
    data: { comments },
  });
});

export const createComment = asyncHandler(async (req, res) => {
  const bug = await assertBugAccess(req.params.id, req.user);
  const { message } = createCommentSchema.parse(req.body);

  const comment = await Comment.create({
    bug: bug._id,
    author: req.user._id,
    message,
  });

  await recordActivity({
    actor: req.user._id,
    bug: bug._id,
    project: bug.project._id,
    action: 'COMMENT_ADDED',
    description: `${req.user.name} commented on ${bug.bugId}`,
  });

  const populated = await Comment.findById(comment._id)
    .populate('author', 'name email role')
    .lean();

  res.status(201).json({
    success: true,
    data: { comment: populated },
  });
});
