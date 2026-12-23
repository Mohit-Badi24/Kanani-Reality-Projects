import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from server directory as primary, with root fallback
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

export const envSchema = z
  .object({
    PORT: z.coerce.number().default(5000),
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    MONGODB_DB_NAME: z.string().default('stockflow'),
    CORS_ORIGIN: z.string().default('http://localhost:5173'),
    JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 characters'),
    JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
    JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 characters'),
    JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
    COOKIE_SECRET: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const isProduction = data.NODE_ENV === 'production';

    if (isProduction) {
      // 1. COOKIE_SECRET must be explicitly provided in production
      if (!data.COOKIE_SECRET || data.COOKIE_SECRET.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['COOKIE_SECRET'],
          message: 'COOKIE_SECRET is strictly required in production mode and cannot be empty.',
        });
      } else if (data.COOKIE_SECRET === 'stockflow_cookie_signing_secret_dev') {
        // 2. Reject insecure development fallback in production
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['COOKIE_SECRET'],
          message: 'Insecure default COOKIE_SECRET is prohibited in production mode. Set a secure secret.',
        });
      } else if (data.COOKIE_SECRET.length < 32) {
        // 3. Require at least 32 characters in production
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['COOKIE_SECRET'],
          message: 'COOKIE_SECRET must be at least 32 characters long in production mode.',
        });
      }

      // 4. Require at least 32 characters for JWT secrets in production
      if (data.JWT_ACCESS_SECRET && data.JWT_ACCESS_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_ACCESS_SECRET'],
          message: 'JWT_ACCESS_SECRET must be at least 32 characters long in production mode.',
        });
      }

      if (data.JWT_REFRESH_SECRET && data.JWT_REFRESH_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_REFRESH_SECRET'],
          message: 'JWT_REFRESH_SECRET must be at least 32 characters long in production mode.',
        });
      }
    } else {
      // Convenient development fallback for local developer environments
      if (!data.COOKIE_SECRET || data.COOKIE_SECRET.trim() === '') {
        data.COOKIE_SECRET = 'stockflow_cookie_signing_secret_dev';
      }
    }
  });

export const parseEnv = (customEnv = process.env, shouldExitOnError = true) => {
  const result = envSchema.safeParse(customEnv);
  if (!result.success) {
    console.error('❌ Invalid or missing environment variables:');
    result.error.issues.forEach((issue) => {
      console.error(`   - ${issue.path.join('.')}: ${issue.message}`);
    });
    if (shouldExitOnError) {
      process.exit(1);
    }
    return result;
  }
  return result.data;
};

export const env = parseEnv(process.env);
