import crypto from 'crypto';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { parseExpiryToMs } from '../utils/jwt.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function generateCsrfToken() {
  return crypto.randomBytes(32).toString('hex');
}

export function getCsrfCookieOptions(req) {
  const isProd = (process.env.NODE_ENV || env.nodeEnv) === 'production';
  return {
    httpOnly: false,
    sameSite: 'lax',
    secure: isProd && Boolean(req.secure),
    maxAge: parseExpiryToMs(process.env.JWT_EXPIRES_IN || env.jwtExpiresIn),
  };
}

export function setCsrfCookie(req, res, token = generateCsrfToken()) {
  res.cookie('csrf_token', token, getCsrfCookieOptions(req));
  return token;
}

export function normalizeOrigin(raw) {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function addConfiguredOrigins(targetSet, rawValue) {
  const items = Array.isArray(rawValue)
    ? rawValue
    : typeof rawValue === 'string'
      ? rawValue.split(',')
      : [];
  for (const item of items) {
    const normalized = normalizeOrigin(item);
    if (normalized) {
      targetSet.add(normalized);
    }
  }
}

// Build trusted origins strictly from deployment configuration, never from request Host or X-Forwarded-Proto
export function getTrustedOrigins(options = {}) {
  const nodeEnv = options.nodeEnv || process.env.NODE_ENV || env.nodeEnv;
  const allowed = new Set();

  if (options.trustedOrigins !== undefined) {
    addConfiguredOrigins(allowed, options.trustedOrigins);
    return allowed;
  }

  const clientUrl =
    process.env.CLIENT_URL !== undefined
      ? process.env.CLIENT_URL
      : nodeEnv === 'production'
        ? ''
        : env.clientUrl;

  addConfiguredOrigins(allowed, clientUrl);
  addConfiguredOrigins(allowed, process.env.TRUSTED_ORIGINS);
  addConfiguredOrigins(allowed, process.env.RENDER_EXTERNAL_URL);

  if (nodeEnv !== 'production') {
    const port = Number(process.env.PORT) || env.port || 5000;
    allowed.add(`http://localhost:${port}`);
    allowed.add(`http://127.0.0.1:${port}`);
  }

  return allowed;
}

function extractHeaderOrigin(req) {
  const originHeader = req.get('origin');
  if (originHeader !== undefined) {
    return normalizeOrigin(originHeader) || 'invalid';
  }
  const refererHeader = req.get('referer');
  if (refererHeader !== undefined) {
    return normalizeOrigin(refererHeader) || 'invalid';
  }
  return null;
}

function timingSafeMatch(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) {
    return false;
  }
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createCsrfProtection(options = {}) {
  return function csrfProtection(req, _res, next) {
    if (SAFE_METHODS.has(req.method)) {
      return next();
    }

    const fetchSite = req.get('sec-fetch-site');
    if (typeof fetchSite === 'string' && fetchSite.trim().toLowerCase() === 'cross-site') {
      return next(new ApiError(403, 'Cross-site request blocked by CSRF policy'));
    }

    const allowedOrigins = getTrustedOrigins(options);
    const requestOrigin = extractHeaderOrigin(req);

    // Reject untrusted or malformed Origin/Referer on all unsafe requests
    if (requestOrigin !== null && !allowedOrigins.has(requestOrigin)) {
      return next(new ApiError(403, 'Untrusted request origin blocked by CSRF policy'));
    }

    // Whenever an auth cookie is present, always enforce trusted origin + CSRF token even if Authorization is also sent
    const hasAuthCookie = Boolean(req.cookies?.token);
    if (hasAuthCookie) {
      if (requestOrigin === null) {
        return next(
          new ApiError(403, 'Origin or Referer header is required for cookie-authenticated requests')
        );
      }

      const cookieToken = req.cookies?.csrf_token;
      const headerToken = req.get('x-csrf-token');
      if (!timingSafeMatch(cookieToken, headerToken)) {
        return next(new ApiError(403, 'Invalid or missing CSRF token'));
      }
    }

    return next();
  };
}

export const csrfProtection = createCsrfProtection();
