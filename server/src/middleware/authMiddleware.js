import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { verifyAccessToken } from '../utils/jwt.js';

export const authenticate = asyncHandler(async (req, _res, next) => {
  let token = null;

  const authHeader = req.headers.authorization;
  if (authHeader !== undefined) {
    // Reject malformed Authorization headers instead of falling back to cookies
    const match =
      typeof authHeader === 'string' ? /^Bearer\s+([^\s]+)$/.exec(authHeader.trim()) : null;
    if (!match) {
      throw new ApiError(401, 'Invalid Authorization header format');
    }
    token = match[1];
  } else if (req.cookies?.token) {
    token = req.cookies.token;
  }

  if (!token) {
    throw new ApiError(401, 'Authentication required');
  }

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    throw new ApiError(401, 'Invalid or expired authentication token');
  }

  // Always authorize from current persisted user record
  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) {
    throw new ApiError(401, 'User account is inactive or no longer exists');
  }

  const currentVersion = typeof user.tokenVersion === 'number' ? user.tokenVersion : 0;
  if (payload.tv !== currentVersion) {
    throw new ApiError(401, 'Session has been revoked. Please sign in again.');
  }

  if (user.approvalStatus && user.approvalStatus !== 'APPROVED') {
    throw new ApiError(403, 'Your account is pending administrator approval');
  }

  req.user = user;
  next();
});
