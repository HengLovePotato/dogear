import { z } from 'zod';

const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  /** "true", "false" or "auto" (secure when NODE_ENV=production). */
  COOKIE_SECURE: z.enum(['true', 'false', 'auto']).default('auto'),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  /** Failed sign-in attempts allowed per email+IP per 15 minutes. */
  AUTH_RATE_LIMIT: z.coerce.number().int().min(1).max(1000).default(10),
});

export type AppConfig = {
  databaseUrl: string;
  cookieSecure: boolean;
  sessionTtlDays: number;
  authRateLimit: number;
};

let cached: AppConfig | undefined;

export function getConfig(): AppConfig {
  if (cached) return cached;
  const env = EnvSchema.parse(process.env);
  cached = {
    databaseUrl: env.DATABASE_URL,
    cookieSecure:
      env.COOKIE_SECURE === 'auto'
        ? process.env.NODE_ENV === 'production'
        : env.COOKIE_SECURE === 'true',
    sessionTtlDays: env.SESSION_TTL_DAYS,
    authRateLimit: env.AUTH_RATE_LIMIT,
  };
  return cached;
}
