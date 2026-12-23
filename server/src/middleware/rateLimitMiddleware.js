import rateLimit from 'express-rate-limit';

function shouldSkipRateLimit(envFlag) {
  return process.env.NODE_ENV === 'test' && process.env[envFlag] !== 'true';
}

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () => Number(process.env.AUTH_RATE_LIMIT_MAX) || 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => shouldSkipRateLimit('TEST_ENFORCE_AUTH_RATE_LIMIT'),
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again later.',
  },
});

// Keyed by IP + normalized email so brute-force is throttled without enabling remote account-lockout DoS
export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () => Number(process.env.LOGIN_RATE_LIMIT_MAX) || 10,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  skip: () => shouldSkipRateLimit('TEST_ENFORCE_AUTH_RATE_LIMIT'),
  keyGenerator: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return `${req.ip}:${email}`;
  },
  message: {
    success: false,
    message: 'Too many failed login attempts for this account from your network. Please try again later.',
  },
});

export const aiRateLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: () => Number(process.env.AI_RATE_LIMIT_MAX) || 15,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => shouldSkipRateLimit('TEST_ENFORCE_AI_RATE_LIMIT'),
  keyGenerator: (req) => req.user?._id?.toString() || req.ip,
  message: {
    success: false,
    message: 'AI analysis rate limit reached. Please wait a few minutes before retrying.',
  },
});
