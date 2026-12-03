import { Router } from 'express';
import { handleGmailWebhook } from '../controllers/webhook.controller';
import { verifyWebhookSecret } from '../middlewares/webhook.middleware';

export const webhookRouter = Router();

webhookRouter.post('/gmail', verifyWebhookSecret, handleGmailWebhook);
