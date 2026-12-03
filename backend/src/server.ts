import 'reflect-metadata';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { AppDataSource } from './config/data-source';
import { env } from './config/env';
import {
  errorHandler,
  notFoundHandler,
} from './middlewares/errorHandler.middleware';
import {
  publicRateLimiter,
  webhookRateLimiter,
} from './middlewares/rateLimit.middleware';
import { adminRouter } from './routes/admin.routes';
import { authRouter } from './routes/auth.routes';
import { catalogRouter } from './routes/catalog.routes';
import { publicRouter } from './routes/public.routes';
import { webhookRouter } from './routes/webhook.routes';

export const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

const allowedOrigins = env.CORS_ORIGINS.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
);
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  }),
);

// Webhook route uses a higher JSON limit (25mb) for base64 attachments and its own rate limiter
app.use(
  '/api/webhooks',
  webhookRateLimiter,
  express.json({ limit: '25mb' }),
  webhookRouter,
);

app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'sic-backend',
    authMode: env.AUTH_MODE,
    dbConnected: AppDataSource.isInitialized,
    timestamp: new Date().toISOString(),
  });
});

app.use('/api', publicRateLimiter);
app.use('/api/public', publicRouter);
app.use('/api/admin', adminRouter);
app.use('/api/auth', authRouter);
app.use('/api/catalogo', catalogRouter);
app.use('/api/catalog', catalogRouter);

app.use(notFoundHandler);
app.use(errorHandler);

async function bootstrap(): Promise<void> {
  try {
    await AppDataSource.initialize();
    console.log(`✅ Database connected (schema: ${env.DB_SCHEMA})`);
  } catch (error) {
    console.warn(
      '⚠️ Database connection failed on startup; starting HTTP server anyway:',
      error instanceof Error ? error.message : error,
    );
  }

  app.listen(env.PORT, () => {
    console.log(`🚀 SIC backend listening on port ${env.PORT} (${env.AUTH_MODE})`);
  });
}

if (require.main === module) {
  void bootstrap();
}
