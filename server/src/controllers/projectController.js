import { Project, PROJECT_STATUSES } from '../models/Project.js';
import { Bug } from '../models/Bug.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createProjectSchema,
  updateProjectSchema,
} from '../validators/projectValidator.js';
import { assertProjectAccess } from '../services/bugService.js';
import { recordActivity } from '../services/activityService.js';

export const listProjects = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.user.role !== 'ADMIN') {
    filter.members = req.user._id;
  }
  if (typeof req.query.status === 'string' && PROJECT_STATUSES.includes(req.query.status)) {
    filter.status = req.query.status;
  }

  const projects = await Project.find(filter)
    .populate('members', 'name role isActive')
    .populate('createdBy', 'name role')
    .sort({ createdAt: -1 })
    .lean();

  const projectIds = projects.map((p) => p._id);
  const bugCounts = await Bug.aggregate([
    { $match: { project: { $in: projectIds } } },
    {
      $group: {
        _id: '$project',
        totalBugs: { $sum: 1 },
        openBugs: {
          $sum: {
            $cond: [{ $in: ['$status', ['New', 'Assigned', 'In Progress', 'Reopened']] }, 1, 0],
          },
        },
        criticalBugs: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ['$severity', 'Critical'] },
                  { $ne: ['$status', 'Closed'] },
                ],
              },
              1,
              0,
            ],
          },
        },
      },
    },
  ]);

  const countMap = new Map(bugCounts.map((c) => [c._id.toString(), c]));
  const enriched = projects.map((p) => ({
    ...p,
    stats: countMap.get(p._id.toString()) || {
      totalBugs: 0,
      openBugs: 0,
      criticalBugs: 0,
    },
  }));

  res.status(200).json({
    success: true,
    data: { projects: enriched },
  });
});

export const createProject = asyncHandler(async (req, res) => {
  const data = createProjectSchema.parse(req.body);

  const duplicate = await Project.findOne({ projectKey: data.projectKey });
  if (duplicate) {
    throw new ApiError(409, `Project key "${data.projectKey}" is already in use`);
  }

  const memberIds = Array.from(new Set([...(data.members || []), req.user._id.toString()]));
  const validUsersCount = await User.countDocuments({
    _id: { $in: memberIds },
    isActive: true,
    approvalStatus: 'APPROVED',
  });
  if (validUsersCount !== memberIds.length) {
    throw new ApiError(400, 'All project members must be active and approved users');
  }

  const project = await Project.create({
    name: data.name,
    description: data.description,
    projectKey: data.projectKey,
    members: memberIds,
    createdBy: req.user._id,
  });

  await recordActivity({
    actor: req.user._id,
    project: project._id,
    action: 'PROJECT_CREATED',
    description: `${req.user.name} created project ${project.name} (${project.projectKey})`,
  });

  const populated = await Project.findById(project._id)
    .populate('members', 'name role')
    .populate('createdBy', 'name role');

  res.status(201).json({
    success: true,
    data: { project: populated },
  });
});

export const getProjectById = asyncHandler(async (req, res) => {
  const project = await assertProjectAccess(req.params.id, req.user);
  await project.populate([
    { path: 'members', select: 'name role isActive' },
    { path: 'createdBy', select: 'name role' },
  ]);

  const bugs = await Bug.find({ project: project._id })
    .populate('reportedBy', 'name role')
    .populate('assignedTo', 'name role')
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  res.status(200).json({
    success: true,
    data: { project, bugs },
  });
});

export const updateProject = asyncHandler(async (req, res) => {
  const project = await assertProjectAccess(req.params.id, req.user);
  const data = updateProjectSchema.parse(req.body);

  if (data.members) {
    const uniqueMembers = Array.from(new Set(data.members));
    const count = await User.countDocuments({
      _id: { $in: uniqueMembers },
      isActive: true,
      approvalStatus: 'APPROVED',
    });
    if (count !== uniqueMembers.length) {
      throw new ApiError(400, 'All project members must be active and approved users');
    }
    project.members = uniqueMembers;
  }

  if (data.name !== undefined) project.name = data.name;
  if (data.description !== undefined) project.description = data.description;
  if (data.status !== undefined) project.status = data.status;

  await project.save();

  await recordActivity({
    actor: req.user._id,
    project: project._id,
    action: data.status === 'ARCHIVED' ? 'PROJECT_ARCHIVED' : 'PROJECT_UPDATED',
    description: `${req.user.name} updated project ${project.name} (${project.projectKey})`,
  });

  const populated = await Project.findById(project._id)
    .populate('members', 'name role')
    .populate('createdBy', 'name role');

  res.status(200).json({
    success: true,
    data: { project: populated },
  });
});

export const deleteProject = asyncHandler(async (req, res) => {
  const project = await assertProjectAccess(req.params.id, req.user);
  const existingBugCount = await Bug.countDocuments({ project: project._id });

  if (existingBugCount > 0) {
    project.status = 'ARCHIVED';
    await project.save();

    await recordActivity({
      actor: req.user._id,
      project: project._id,
      action: 'PROJECT_ARCHIVED',
      description: `${req.user.name} archived project ${project.name} (${existingBugCount} existing bugs preserved)`,
    });

    return res.status(200).json({
      success: true,
      message: 'Project has existing bugs and was archived to preserve audit history',
      data: { archived: true, project },
    });
  }

  await project.deleteOne();
  return res.status(200).json({
    success: true,
    message: 'Project deleted successfully',
    data: { deleted: true },
  });
});
