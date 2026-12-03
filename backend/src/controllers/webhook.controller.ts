import { NextFunction, Request, Response } from 'express';
import {
  gmailWebhookPayloadSchema,
  ingestGmailThread,
} from '../services/webhookIngestion.service';

export async function handleGmailWebhook(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const payload = gmailWebhookPayloadSchema.parse(req.body);
    const result = await ingestGmailThread(payload);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}
