import rateLimit from 'express-rate-limit';

export interface RateLimitConfig {
  authMax?: number;
  mutationMax?: number;
  apiMax?: number;
  windowMs?: number;
}

export function createRateLimiters(config: RateLimitConfig = {}) {
  const windowMs = config.windowMs ?? 15 * 60 * 1000;

  const authLimiter = rateLimit({
    windowMs,
    max: config.authMax ?? 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please try again shortly.', code: 'RATE_LIMITED' },
  });

  const mutationLimiter = rateLimit({
    windowMs,
    max: config.mutationMax ?? 80,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many write requests. Please slow down.', code: 'RATE_LIMITED' },
  });

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: config.apiMax ?? 400,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Rate limit exceeded. Please try again in a minute.', code: 'RATE_LIMITED' },
  });

  return { authLimiter, mutationLimiter, apiLimiter };
}
