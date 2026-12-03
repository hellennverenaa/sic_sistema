import rateLimit from 'express-rate-limit';
import { env } from '../config/env';

const isTestEnv = (): boolean => env.NODE_ENV === 'test';

export const publicRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.RATE_LIMIT_MAX_PUBLIC,
  standardHeaders: true,
  legacyHeaders: false,
  skip: isTestEnv,
  message: {
    error: 'Too many requests, please try again later',
    code: 'RATE_LIMIT_EXCEEDED',
  },
});

export const webhookRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.RATE_LIMIT_MAX_WEBHOOK,
  standardHeaders: true,
  legacyHeaders: false,
  skip: isTestEnv,
  message: {
    error: 'Too many webhook requests, please try again later',
    code: 'WEBHOOK_RATE_LIMIT_EXCEEDED',
  },
});
