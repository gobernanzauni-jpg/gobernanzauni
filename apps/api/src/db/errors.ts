/**
 * Typed HTTP-aware application errors mapped cleanly by the global error handler.
 */
export class AppError extends Error {
  public readonly status: number;
  public readonly code?: string;
  public readonly details?: unknown;

  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class BadRequestError extends AppError {
  constructor(message: string, code?: string, details?: unknown) {
    super(400, message, code, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message: string, code = 'UNAUTHORIZED') {
    super(401, message, code);
  }
}

export class ForbiddenError extends AppError {
  constructor(message: string, code = 'FORBIDDEN') {
    super(403, message, code);
  }
}

export class NotFoundError extends AppError {
  constructor(message: string, code = 'NOT_FOUND') {
    super(404, message, code);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, code = 'CONFLICT', details?: unknown) {
    super(409, message, code, details);
  }
}

interface PgErrorLike {
  code?: string;
  constraint_name?: string;
  detail?: string;
  message?: string;
}

/**
 * Checks whether an unknown error carries a PostgreSQL SQLSTATE code.
 */
export function getPgErrorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as PgErrorLike).code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}

/**
 * Converts common PostgreSQL constraint/input errors into domain HTTP errors.
 */
export function mapPostgresError(error: unknown): AppError | null {
  const code = getPgErrorCode(error);
  if (!code) {
    return null;
  }

  const pgErr = error as PgErrorLike;
  switch (code) {
    case '23505':
      return new ConflictError(
        'Ya existe un registro con los mismos datos únicos.',
        'UNIQUE_VIOLATION',
        { constraint: pgErr.constraint_name },
      );
    case '23503':
      return new ConflictError(
        'No se puede completar la operación porque el registro está referenciado por otros datos.',
        'FK_VIOLATION',
        { constraint: pgErr.constraint_name },
      );
    case '22P02':
      return new BadRequestError('Formato de dato inválido.', 'INVALID_SYNTAX');
    default:
      return null;
  }
}
