import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from '../validators/authValidator.js';

function signToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), role: user.role },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

function getCookieOptions(req) {
  const isProd = (process.env.NODE_ENV || env.nodeEnv) === 'production';
  const isHttps = Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https');
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd && isHttps,
  };
}

function setAuthCookie(req, res, token) {
  res.cookie('token', token, {
    ...getCookieOptions(req),
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export const register = asyncHandler(async (req, res) => {
  const data = registerSchema.parse(req.body);

  const existing = await User.findOne({ email: data.email });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists');
  }

  const userCount = await User.countDocuments();
  let assignedRole = data.role || 'TESTER';

  // Prevent unauthenticated self-elevation to ADMIN after initial setup
  if (assignedRole === 'ADMIN' && userCount > 0) {
    throw new ApiError(
      403,
      'Admin accounts can only be provisioned by an existing administrator'
    );
  }

  // First workspace user is auto-approved; all subsequent public registrations require admin approval
  const isBootstrapUser = userCount === 0;
  const user = await User.create({
    name: data.name,
    email: data.email,
    password: data.password,
    role: assignedRole,
    approvalStatus: isBootstrapUser ? 'APPROVED' : 'PENDING',
    approvedAt: isBootstrapUser ? new Date() : null,
  });

  if (!isBootstrapUser) {
    return res.status(201).json({
      success: true,
      message: 'Your request has been forwarded to admin, please wait for approval.',
      data: {
        user,
        pendingApproval: true,
      },
    });
  }

  const token = signToken(user);
  setAuthCookie(req, res, token);

  return res.status(201).json({
    success: true,
    data: {
      user,
      token,
      pendingApproval: false,
    },
  });
});

export const login = asyncHandler(async (req, res) => {
  const data = loginSchema.parse(req.body);

  const user = await User.findOne({ email: data.email }).select('+password');
  if (!user) {
    throw new ApiError(401, 'Invalid email or password');
  }

  const valid = await user.comparePassword(data.password);
  if (!valid) {
    throw new ApiError(401, 'Invalid email or password');
  }

  if (user.approvalStatus === 'PENDING') {
    throw new ApiError(403, 'Your request has been forwarded to admin, please wait for approval.');
  }

  if (user.approvalStatus === 'REJECTED') {
    throw new ApiError(403, 'Your request has been rejected.');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'Your account has been deactivated. Contact an administrator.');
  }

  const token = signToken(user);
  setAuthCookie(req, res, token);

  res.status(200).json({
    success: true,
    data: {
      user: user.toJSON(),
      token,
    },
  });
});

export const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      user: req.user,
    },
  });
});

export const updateMe = asyncHandler(async (req, res) => {
  const data = updateProfileSchema.parse(req.body);
  const updated = await User.findByIdAndUpdate(req.user._id, data, {
    new: true,
    runValidators: true,
  });

  res.status(200).json({
    success: true,
    data: {
      user: updated,
    },
  });
});

export const logout = asyncHandler(async (req, res) => {
  res.clearCookie('token', getCookieOptions(req));

  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
});
