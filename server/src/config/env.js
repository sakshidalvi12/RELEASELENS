import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const LOG_PREFIX = '[ReleaseLens]';

const envSchema = z.object({
  PORT: z
    .string()
    .regex(/^\d{2,5}$/, 'PORT must be a number between 10 and 65535')
    .default('5000'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  MONGODB_URI: z
    .string()
    .min(1, 'MONGODB_URI is required')
    .regex(/^mongodb(\+srv)?:\/\//, 'MONGODB_URI must start with mongodb:// or mongodb+srv://'),
  MONGODB_URI_TEST: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\//, 'MONGODB_URI_TEST must start with mongodb://')
    .default('mongodb://127.0.0.1:27017/releaselens_test'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  SNAPSHOT_HMAC_KEY: z.string().min(16, 'SNAPSHOT_HMAC_KEY must be at least 16 characters'),
  CLIENT_URL: z.string().url().default('http://localhost:5173'),
  SEED_DEMO_PASSWORD: z.string().min(8, 'SEED_DEMO_PASSWORD must be at least 8 characters').optional()
});

export function loadEnv() {
  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    throw new Error(`${LOG_PREFIX} Invalid environment variables: ${details}`);
  }

  return parsed.data;
}

export const env = loadEnv();

export { LOG_PREFIX };
