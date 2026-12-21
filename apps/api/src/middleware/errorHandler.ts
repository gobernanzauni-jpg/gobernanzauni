import type { ErrorHandler } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { ZodError } from 'zod';
import { AppError, mapPostgresError } from '../db/errors.js';

/**
 * Global Hono error handler translating AppError, ZodError, and PostgreSQL errors into JSON responses.
 */
export const globalErrorHandler: ErrorHandler = (err, c) => {
  if (err instanceof AppError) {
    return c.json(
      {
        message: err.message,
        ...(err.code ? { code: err.code } : {}),
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
      err.status as ContentfulStatusCode,
    );
  }

  if (err instanceof ZodError) {
    const firstMsg = err.issues[0]?.message ?? 'Datos de entrada inválidos.';
    return c.json(
      {
        message: firstMsg,
        code: 'VALIDATION_ERROR',
        details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
      400,
    );
  }

  const pgMapped = mapPostgresError(err);
  if (pgMapped) {
    return c.json(
      {
        message: pgMapped.message,
        ...(pgMapped.code ? { code: pgMapped.code } : {}),
      },
      pgMapped.status as ContentfulStatusCode,
    );
  }

  console.error('[API Error]', err);
  return c.json(
    {
      message: 'Error interno del servidor.',
      code: 'INTERNAL_ERROR',
    },
    500,
  );
};
