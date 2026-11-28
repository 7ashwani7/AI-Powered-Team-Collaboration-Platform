import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  MONGODB_URI: z.string().optional().default(''),
  JWT_ACCESS_SECRET: z.string().optional().default(''),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_SECRET: z.string().optional().default(''),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  INTEGRATION_ENCRYPTION_KEY: z.string().optional().default(''),
  GITHUB_CLIENT_ID: z.string().optional().default(''),
  GITHUB_CLIENT_SECRET: z.string().optional().default(''),
  GITHUB_CALLBACK_URL: z
    .string()
    .optional()
    .default('http://localhost:5000/api/v1/integrations/github/callback'),
  GITHUB_WEBHOOK_SECRET: z.string().optional().default(''),
  AI_PROVIDER: z.enum(['disabled', 'openai', 'gemini', 'anthropic']).default('disabled'),
  AI_API_KEY: z.string().optional().default(''),
  AI_MODEL: z.string().optional().default(''),
  AI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(20000),
  AI_MAX_TOKENS_PER_REQUEST: z.coerce.number().int().min(100).max(16000).default(1500),
  AI_DAILY_WORKSPACE_TOKEN_LIMIT: z.coerce.number().int().min(1000).default(250000),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  EMAIL_FROM: z.string().default('noreply@unifiedops.local'),
  UPLOAD_MAX_SIZE_MB: z.coerce.number().int().min(1).max(50).default(10),
  UPLOAD_DIR: z.string().default('./uploads'),
});

/**
 * Parses and validates runtime environment configuration.
 * Fails fast in production when mandatory security or database settings are absent.
 */
export function loadEnv(rawEnv = process.env) {
  const parsed = envSchema.safeParse(rawEnv);

  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  const data = parsed.data;

  if (data.NODE_ENV === 'production') {
    const requiredInProd = [
      'MONGODB_URI',
      'JWT_ACCESS_SECRET',
      'JWT_REFRESH_SECRET',
      'INTEGRATION_ENCRYPTION_KEY',
    ];
    const missing = requiredInProd.filter((key) => !data[key]);
    if (missing.length > 0) {
      throw new Error(`Missing required production environment variables: ${missing.join(', ')}`);
    }
  }

  const devFallbackAccess = 'dev_only_access_secret_replace_in_production_32chars';
  const devFallbackRefresh = 'dev_only_refresh_secret_replace_in_production_32chars';
  const devFallbackEnc = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

  return Object.freeze({
    ...data,
    JWT_ACCESS_SECRET:
      data.JWT_ACCESS_SECRET || (data.NODE_ENV !== 'production' ? devFallbackAccess : ''),
    JWT_REFRESH_SECRET:
      data.JWT_REFRESH_SECRET || (data.NODE_ENV !== 'production' ? devFallbackRefresh : ''),
    INTEGRATION_ENCRYPTION_KEY:
      data.INTEGRATION_ENCRYPTION_KEY || (data.NODE_ENV !== 'production' ? devFallbackEnc : ''),
    CLIENT_ORIGINS: data.CLIENT_ORIGIN.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  });
}

export const env = loadEnv();
