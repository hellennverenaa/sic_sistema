import { Request, Response, Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware';

export const authRouter = Router();

authRouter.get('/me', requireAuth, (req: Request, res: Response) => {
  res.status(200).json({ user: req.user });
});
