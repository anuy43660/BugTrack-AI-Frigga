import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parseExpiryToMs, signAccessToken } from '../utils/jwt.js';
import { getCsrfCookieOptions, setCsrfCookie } from '../middleware/csrfMiddleware.js';
import {
  loginSchema,
  publicRegisterSchema,
  updateProfileSchema,
} from '../validators/authValidator.js';

function getCookieOptions(req) {
  const isProd = (process.env.NODE_ENV || env.nodeEnv) === 'production';
  // Rely on Express req.secure which respects configured trust proxy hops
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd && Boolean(req.secure),
  };
}

function setAuthCookie(req, res, token) {
  res.cookie('token', token, {
    ...getCookieOptions(req),
    maxAge: parseExpiryToMs(process.env.JWT_EXPIRES_IN || env.jwtExpiresIn),
  });
}

export const getCsrfToken = asyncHandler(async (req, res) => {
  const csrfToken = setCsrfCookie(req, res);
  res.status(200).json({
    success: true,
    data: { csrfToken },
  });
});

export const register = asyncHandler(async (req, res) => {
  // Always strip client-supplied role; public registration creates a PENDING TESTER only
  const data = publicRegisterSchema.parse(req.body);

  const existing = await User.findOne({ email: data.email });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists');
  }

  const user = await User.create({
    name: data.name,
    email: data.email,
    password: data.password,
    role: 'TESTER',
    approvalStatus: 'PENDING',
    approvedAt: null,
  });

  return res.status(201).json({
    success: true,
    message: 'Your request has been forwarded to admin, please wait for approval.',
    data: {
      user,
      pendingApproval: true,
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

  const token = signAccessToken(user);
  setAuthCookie(req, res, token);
  const csrfToken = setCsrfCookie(req, res);

  res.status(200).json({
    success: true,
    data: {
      user: user.toJSON(),
      token,
      csrfToken,
    },
  });
});

export const getMe = asyncHandler(async (req, res) => {
  if (!req.cookies?.csrf_token) {
    setCsrfCookie(req, res);
  }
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
  // Bump tokenVersion so previously issued JWTs are immediately rejected
  await User.findByIdAndUpdate(req.user._id, { $inc: { tokenVersion: 1 } });

  res.clearCookie('token', getCookieOptions(req));
  const csrfOpts = getCsrfCookieOptions(req);
  delete csrfOpts.maxAge;
  res.clearCookie('csrf_token', csrfOpts);

  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
});
