import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { env } from '../config/env.js';

export const JWT_ALGORITHM = 'HS256';
export const JWT_ISSUER = 'bugtrack-ai';
export const JWT_AUDIENCE = 'bugtrack-ai-client';

const UNIT_MS = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

export function parseExpiryToMs(expiresIn = env.jwtExpiresIn) {
  if (typeof expiresIn === 'number' && Number.isFinite(expiresIn) && expiresIn > 0) {
    return expiresIn * 1000;
  }
  const str = String(expiresIn || '7d').trim();
  if (/^\d+$/.test(str)) {
    return Number(str) * 1000;
  }
  const match = str.match(/^(\d+)([smhd])$/i);
  if (!match) {
    return 7 * 24 * 60 * 60 * 1000;
  }
  return Number(match[1]) * UNIT_MS[match[2].toLowerCase()];
}

export function signAccessToken(user, expiresInOverride) {
  const expiresIn = expiresInOverride || process.env.JWT_EXPIRES_IN || env.jwtExpiresIn;
  const secret = process.env.JWT_SECRET || env.jwtSecret;
  return jwt.sign(
    {
      sub: user._id.toString(),
      tv: typeof user.tokenVersion === 'number' ? user.tokenVersion : 0,
    },
    secret,
    {
      algorithm: JWT_ALGORITHM,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn,
    }
  );
}

export function verifyAccessToken(token) {
  const secret = process.env.JWT_SECRET || env.jwtSecret;
  const payload = jwt.verify(token, secret, {
    algorithms: [JWT_ALGORITHM],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });

  if (
    !payload ||
    typeof payload !== 'object' ||
    typeof payload.sub !== 'string' ||
    !mongoose.Types.ObjectId.isValid(payload.sub) ||
    typeof payload.tv !== 'number' ||
    !Number.isInteger(payload.tv) ||
    payload.tv < 0 ||
    typeof payload.exp !== 'number'
  ) {
    throw new Error('Malformed token claims');
  }

  return payload;
}
