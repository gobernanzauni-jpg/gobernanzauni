import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(8080),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET must be at least 32 characters')
    .default('ComedorUniLocalDevJwtSecretKey2026Seguro32Chars'),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  CORS_ALLOWED_ORIGINS: z
    .string()
    .default('https://erp-comedor.onrender.com,http://localhost:5173,http://localhost:3000,http://localhost:8080'),
  APP_TIMEZONE: z.string().default('America/Lima'),
  PASE_MANUAL_TTL_DIAS: z.coerce.number().int().positive().default(7),
});

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;

/**
 * Parses and caches validated environment variables for the API process.
 */
export function getEnv(): AppEnv {
  if (cachedEnv) {
    return cachedEnv;
  }

  const parsed = envSchema.safeParse({
    NODE_ENV: process.env.NODE_ENV,
    PORT: process.env.PORT,
    DATABASE_URL: process.env.DATABASE_URL,
    JWT_SECRET: process.env.JWT_SECRET,
    COOKIE_SECURE: process.env.COOKIE_SECURE,
    CORS_ALLOWED_ORIGINS: process.env.CORS_ALLOWED_ORIGINS,
    APP_TIMEZONE: process.env.APP_TIMEZONE,
    PASE_MANUAL_TTL_DIAS: process.env.PASE_MANUAL_TTL_DIAS,
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}

/**
 * Clears cached env (intended for unit tests).
 */
export function resetEnvCache(): void {
  cachedEnv = null;
}
