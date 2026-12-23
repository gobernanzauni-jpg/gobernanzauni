import type { MiddlewareHandler } from 'hono';
import { cors } from 'hono/cors';
import { getEnv } from '../env.js';

function matchesOriginPattern(origin: string, pattern: string): boolean {
  if (pattern === '*') {
    return true;
  }
  if (!pattern.includes('*')) {
    return origin === pattern;
  }
  const escaped = pattern
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`).test(origin);
}

/**
 * Configures CORS using CORS_ALLOWED_ORIGINS comma-separated wildcard patterns.
 */
export function createCorsMiddleware(): MiddlewareHandler {
  const patterns = getEnv()
    .CORS_ALLOWED_ORIGINS.split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  return cors({
    origin: (origin) => {
      if (!origin) {
        return patterns[0] ?? '*';
      }
      return patterns.some((p) => matchesOriginPattern(origin, p)) ? origin : '';
    },
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowHeaders: ['Authorization', 'Content-Type', 'Accept', 'X-Requested-With', 'Idempotency-Key', 'X-Device-Id', 'If-None-Match'],
    exposeHeaders: ['ETag'],
    credentials: true,
    maxAge: 3600,
  });
}
