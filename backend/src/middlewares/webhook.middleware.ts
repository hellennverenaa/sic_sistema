import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';

/**
 * Validates the X-Webhook-Secret header using constant-time comparison.
 */
export function verifyWebhookSecret(req: Request, res: Response, next: NextFunction): void {
  const providedSecret = req.header('x-webhook-secret');

  if (!providedSecret) {
    res.status(401).json({
      error: 'Invalid webhook secret',
      code: 'UNAUTHORIZED_WEBHOOK',
    });
    return;
  }

  const providedBuf = Buffer.from(providedSecret, 'utf8');
  const expectedBuf = Buffer.from(env.WEBHOOK_SECRET, 'utf8');

  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    res.status(401).json({
      error: 'Invalid webhook secret',
      code: 'UNAUTHORIZED_WEBHOOK',
    });
    return;
  }

  next();
}
