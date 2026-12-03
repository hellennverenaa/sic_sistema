import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3001),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://postgres:postgres@localhost:5432/sic_db'),
  DB_SCHEMA: z.string().min(1).default('sic'),
  WEBHOOK_SECRET: z.string().min(1).default('dev-webhook-secret'),
  AUTH_MODE: z.enum(['mock', 'dass_auth']).default('mock'),
  DASS_AUTH_URL: z.string().url().optional(),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:3000'),
  UPLOAD_DIR: z.string().default('uploads'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX_PUBLIC: z.coerce.number().int().positive().default(300),
  RATE_LIMIT_MAX_WEBHOOK: z.coerce.number().int().positive().default(120),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export type Env = z.infer<typeof envSchema>;
export const env: Env = parsed.data;
