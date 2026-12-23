import mongoose from 'mongoose';
import { Bug } from '../models/Bug.js';
import { Project } from '../models/Project.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { generateBugId } from '../utils/generateBugId.js';
import { fileStorage } from '../utils/storage.js';
import { recordActivity } from './activityService.js';

export const ALLOWED_TRANSITIONS = {
  New: ['Assigned', 'In Progress'],
  Assigned: ['In Progress'],
  'In Progress': ['Fixed'],
  Fixed: ['Closed', 'Reopened'],
  Reopened: ['Assigned', 'In Progress'],
  Closed: ['Reopened'],
};

const SEVERITY_TO_DEFAULT_PRIORITY = {
  Critical: 'P0',
  High: 'P1',
  Medium: 'P2',
  Low: 'P3',
};

export async function getAccessibleProjectIds(user) {
  if (user.role === 'ADMIN') {
    return null;
  }
  const projects = await Project.find({ members: user._id }).select('_id').lean();
  return projects.map((p) => p._id);
}

export async function assertProjectAccess(projectId, user) {
  if (!mongoose.Types.ObjectId.isValid(projectId)) {
    throw new ApiError(400, 'Invalid project ID');
  }
  const project = await Project.findById(projectId);
  if (!project) {
    throw new ApiError(404, 'Project not found');
  }

  if (user.role !== 'ADMIN') {
    const isMember = project.members.some((memberId) => memberId.toString() === user._id.toString());
    if (!isMember) {
      throw new ApiError(403, 'You do not have access to this project');
    }
  }

  return project;
}

export async function assertBugAccess(bugId, user) {
  if (!mongoose.Types.ObjectId.isValid(bugId)) {
    throw new ApiError(400, 'Invalid bug ID');
  }
  const bug = await Bug.findById(bugId)
    .populate('project', 'name projectKey status members')
    .populate('reportedBy', 'name role')
    .populate('assignedTo', 'name role')
    .populate('verifiedBy', 'name role')
    .populate('statusHistory.changedBy', 'name role');

  if (!bug) {
    throw new ApiError(404, 'Bug report not found');
  }

  if (user.role === 'ADMIN') {
    return bug;
  }

  const userId = user._id.toString();
  const isProjectMember = (bug.project?.members || []).some((m) => m.toString() === userId);
  const isReporter = bug.reportedBy?._id?.toString() === userId;
  const isAssignee = bug.assignedTo?._id?.toString() === userId;

  if (!isProjectMember && !isReporter && !isAssignee) {
    throw new ApiError(403, 'You do not have permission to access this bug report');
  }

  return bug;
}

export async function createBugReport(payload, files, user) {
  const project = await assertProjectAccess(payload.project, user);
  if (project.status !== 'ACTIVE') {
    throw new ApiError(400, 'Cannot report bugs on an archived project');
  }

  const savedScreenshots = [];
  try {
    for (const file of files || []) {
      const saved = await fileStorage.saveImage(file.buffer, file.originalname);
      savedScreenshots.push(saved);
    }

    const bugId = await generateBugId();
    const priority = payload.priority || SEVERITY_TO_DEFAULT_PRIORITY[payload.severity] || 'P2';

    const bug = await Bug.create({
      ...payload,
      bugId,
      priority,
      status: 'New',
      reportedBy: user._id,
      screenshots: savedScreenshots,
      statusHistory: [
        {
          from: null,
          to: 'New',
          changedBy: user._id,
          note: 'Bug report created',
        },
      ],
    });

    await recordActivity({
      actor: user._id,
      bug: bug._id,
      project: project._id,
      action: 'BUG_CREATED',
      description: `${user.name} reported ${bug.bugId}: ${bug.title}`,
    });

    return Bug.findById(bug._id)
      .populate('project', 'name projectKey')
      .populate('reportedBy', 'name role')
      .populate('assignedTo', 'name role');
  } catch (err) {
    await Promise.all(savedScreenshots.map((shot) => fileStorage.deleteFile(shot.storageKey)));
    throw err;
  }
}

export async function assignBugDeveloper(bugId, developerId, adminUser) {
  const bug = await assertBugAccess(bugId, adminUser);

  const developer = await User.findById(developerId);
  if (!developer || !developer.isActive || developer.approvalStatus !== 'APPROVED') {
    throw new ApiError(404, 'Selected developer account not found, inactive, or not approved');
  }
  if (developer.role !== 'DEVELOPER') {
    throw new ApiError(400, 'Bugs can only be assigned to users with the DEVELOPER role');
  }

  // Ensure assigned developer has project visibility
  await Project.findByIdAndUpdate(bug.project._id, {
    $addToSet: { members: developer._id },
  });

  const previousStatus = bug.status;
  bug.assignedTo = developer._id;

  if (previousStatus === 'New' || previousStatus === 'Reopened') {
    bug.status = 'Assigned';
    bug.statusHistory.push({
      from: previousStatus,
      to: 'Assigned',
      changedBy: adminUser._id,
      note: `Assigned to ${developer.name}`,
    });
  }

  await bug.save();

  await recordActivity({
    actor: adminUser._id,
    bug: bug._id,
    project: bug.project._id,
    action: 'BUG_ASSIGNED',
    description: `${adminUser.name} assigned ${bug.bugId} to ${developer.name}`,
  });

  return assertBugAccess(bug._id, adminUser);
}

export async function transitionBugStatus(bugId, { status: targetStatus, resolutionNotes, note }, user) {
  const bug = await assertBugAccess(bugId, user);
  const currentStatus = bug.status;

  if (currentStatus === targetStatus) {
    throw new ApiError(400, `Bug is already in "${targetStatus}" status`);
  }

  const allowedNext = ALLOWED_TRANSITIONS[currentStatus] || [];
  if (!allowedNext.includes(targetStatus)) {
    throw new ApiError(
      400,
      `Invalid status transition from "${currentStatus}" to "${targetStatus}". Allowed: ${allowedNext.join(', ') || 'none'}`
    );
  }

  // Enforce role permissions per workflow stage
  const isAssignee = bug.assignedTo?._id?.toString() === user._id.toString();

  if (targetStatus === 'Assigned' && user.role !== 'ADMIN') {
    throw new ApiError(403, 'Only administrators can move bugs to Assigned');
  }

  if (targetStatus === 'In Progress' || targetStatus === 'Fixed') {
    if (user.role === 'TESTER') {
      throw new ApiError(403, 'Testers cannot mark bugs as In Progress or Fixed');
    }
    if (user.role === 'DEVELOPER' && !isAssignee) {
      throw new ApiError(403, 'Only the assigned developer can update investigation progress');
    }
  }

  if (targetStatus === 'Closed' || targetStatus === 'Reopened') {
    if (user.role === 'DEVELOPER') {
      throw new ApiError(403, 'Developers cannot verify, close, or reopen bugs');
    }
  }

  if (targetStatus === 'Fixed' && resolutionNotes) {
    bug.resolutionNotes = resolutionNotes;
  }

  if (targetStatus === 'Closed') {
    bug.verifiedBy = user._id;
  }

  if (targetStatus === 'Reopened') {
    bug.verifiedBy = null;
  }

  bug.status = targetStatus;
  bug.statusHistory.push({
    from: currentStatus,
    to: targetStatus,
    changedBy: user._id,
    note: note || (targetStatus === 'Fixed' && resolutionNotes ? resolutionNotes.slice(0, 200) : ''),
  });

  await bug.save();

  await recordActivity({
    actor: user._id,
    bug: bug._id,
    project: bug.project._id,
    action: 'STATUS_CHANGED',
    description: `${user.name} changed ${bug.bugId} status from ${currentStatus} to ${targetStatus}`,
  });

  return assertBugAccess(bug._id, user);
}
