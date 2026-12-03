import { Router } from 'express';
import {
  handleGetPublicAttachment,
  handleGetPublicCommunicationDetail,
  handleGetPublicMetadata,
  handleGetPublicQrCommunications,
  handleListPublicCommunications,
  handlePostTvConfirm,
  handlePublicSseEvents,
} from '../controllers/public.controller';

export const publicRouter = Router();

publicRouter.get('/metadata', handleGetPublicMetadata);
publicRouter.get('/communications', handleListPublicCommunications);
publicRouter.get('/communications/:dispatchId', handleGetPublicCommunicationDetail);
publicRouter.get('/qr/:unitCode/:brandCode/:slug', handleGetPublicQrCommunications);
publicRouter.get('/events/:unitCode/:brandCode', handlePublicSseEvents);
publicRouter.post('/tv/confirm', handlePostTvConfirm);
publicRouter.get('/attachments/:storedName', handleGetPublicAttachment);
