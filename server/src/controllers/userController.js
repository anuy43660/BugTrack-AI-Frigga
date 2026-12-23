import mongoose from 'mongoose';
import { APPROVAL_STATUSES, User, USER_ROLES } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { adminUpdateUserSchema, registerSchema } from '../validators/authValidator.js';
import { recordActivity } from '../services/activityService.js';

export const listUsers = asyncHandler(async (req, res) => {
  const filter = {};
  if (typeof req.query.role === 'string' && USER_ROLES.includes(req.query.role)) {
    filter.role = req.query.role;
  }
  if (req.query.active === 'true') {
    filter.isActive = true;
    filter.approvalStatus = { $nin: ['PENDING', 'REJECTED'] };
  }
  if (
    typeof req.query.approvalStatus === 'string' &&
    APPROVAL_STATUSES.includes(req.query.approvalStatus) &&
    req.user.role === 'ADMIN'
  ) {
    filter.approvalStatus = req.query.approvalStatus;
  }

  // Non-admins only see approved, active team members without exposing email addresses
  const selectFields =
    req.user.role === 'ADMIN'
      ? 'name email role avatar isActive approvalStatus approvedAt createdAt'
      : 'name role avatar isActive';

  if (req.user.role !== 'ADMIN') {
    filter.isActive = true;
    filter.approvalStatus = { $nin: ['PENDING', 'REJECTED'] };
  }

  const users = await User.find(filter)
    .select(selectFields)
    .sort({ createdAt: -1 })
    .lean();

  // Surface pending approval requests first for admins
  const order = { PENDING: 0, APPROVED: 1, REJECTED: 2 };
  users.sort((a, b) => {
    const statusDiff = (order[a.approvalStatus || 'APPROVED'] ?? 1) - (order[b.approvalStatus || 'APPROVED'] ?? 1);
    if (statusDiff !== 0) return statusDiff;
    return a.name.localeCompare(b.name);
  });

  res.status(200).json({
    success: true,
    data: { users },
  });
});

export const createUserByAdmin = asyncHandler(async (req, res) => {
  const data = registerSchema.parse(req.body);
  const existing = await User.findOne({ email: data.email });
  if (existing) {
    throw new ApiError(409, 'A user with this email already exists');
  }

  const user = await User.create({
    name: data.name,
    email: data.email,
    password: data.password,
    role: data.role || 'DEVELOPER',
    approvalStatus: 'APPROVED',
    approvedBy: req.user._id,
    approvedAt: new Date(),
  });

  res.status(201).json({
    success: true,
    data: { user },
  });
});

export const updateUserByAdmin = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw new ApiError(400, 'Invalid user ID');
  }

  const data = adminUpdateUserSchema.parse(req.body);
  const target = await User.findById(req.params.id);
  if (!target) {
    throw new ApiError(404, 'User not found');
  }

  if (target._id.toString() === req.user._id.toString() && data.isActive === false) {
    throw new ApiError(400, 'Administrators cannot deactivate their own account');
  }

  if (data.role !== undefined && data.role !== target.role) {
    target.role = data.role;
    target.tokenVersion = (target.tokenVersion || 0) + 1;
  }
  if (data.isActive !== undefined) {
    target.isActive = data.isActive;
    if (data.isActive === false) {
      target.tokenVersion = (target.tokenVersion || 0) + 1;
    }
  }

  if (data.approvalStatus !== undefined) {
    target.approvalStatus = data.approvalStatus;
    if (data.approvalStatus === 'APPROVED') {
      target.approvedBy = req.user._id;
      target.approvedAt = new Date();
      target.isActive = true;
      await recordActivity({
        actor: req.user._id,
        action: 'USER_APPROVED',
        description: `${req.user.name} approved registration for ${target.name}`,
      });
    } else if (data.approvalStatus === 'REJECTED') {
      target.isActive = false;
      target.tokenVersion = (target.tokenVersion || 0) + 1;
      await recordActivity({
        actor: req.user._id,
        action: 'USER_REJECTED',
        description: `${req.user.name} declined registration for ${target.name}`,
      });
    }
  }

  await target.save();

  res.status(200).json({
    success: true,
    data: { user: target },
  });
});
