import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from root workspace if available, or local directory
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(5000),
  WEB_ORIGIN: z.string().url().default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DIRECT_URL: z.string().optional(),
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  GITHUB_APP_ID: z.string().optional(),
  GITHUB_APP_SLUG: z.string().optional(),
  GITHUB_CLIENT_ID: z.string().optional(),
  GITHUB_CLIENT_SECRET: z.string().optional(),
  GITHUB_WEBHOOK_SECRET: z.string().optional(),
  GITHUB_PRIVATE_KEY: z.string().optional(),
  SESSION_SECRET: z.string().min(16, 'SESSION_SECRET must be at least 16 characters long').default('orbital-session-secret-change-in-production-12345'),
  SESSION_COOKIE_NAME: z.string().default('orbital.sid'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).optional(),
}).refine(
  (data) => {
    if (data.NODE_ENV === 'production' && data.SESSION_SECRET === 'orbital-session-secret-change-in-production-12345') {
      return false;
    }
    return true;
  },
  {
    message: 'A secure, non-default SESSION_SECRET must be explicitly configured in production',
    path: ['SESSION_SECRET'],
  }
);

export function validateEnv(customEnv = process.env) {
  const parsed = envSchema.safeParse(customEnv);

  if (!parsed.success) {
    const errorDetails = parsed.error.issues
      .map((issue) => `  - [${issue.path.join('.')}]: ${issue.message}`)
      .join('\n');
    throw new Error(
      `❌ Invalid or missing environment configuration:\n${errorDetails}\n\nPlease check your .env file or reference .env.example.`
    );
  }

  return parsed.data;
}

export const env = validateEnv();
