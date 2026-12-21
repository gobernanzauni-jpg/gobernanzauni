import { describe, expect, it, beforeEach } from 'vitest';
import {
  addDaysToDateString,
  formatDateAndTimeParts,
  normalizeTimeString,
  timeToSeconds,
  toLimaParts,
} from '../../lib/time.js';
import { resetEnvCache } from '../../env.js';
import { signUserToken, verifyUserToken } from '../../lib/jwt.js';
import { mapPostgresError } from '../../db/errors.js';

describe('time utilities (America/Lima)', () => {
  it('converts late-evening UTC instants into the previous Lima calendar day', () => {
    const instant = new Date('2026-12-20T02:30:00.000Z');
    const parts = toLimaParts(instant);

    expect(parts.date).toBe('2026-12-19');
    expect(parts.time).toBe('21:30:00');
    expect(parts.hour).toBe(21);
    expect(parts.dayOfWeek).toBe(6);
  });

  it('adds calendar days without UTC drift', () => {
    expect(addDaysToDateString('2026-12-19', 1)).toBe('2026-12-20');
    expect(addDaysToDateString('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('normalizes time strings and parses seconds', () => {
    expect(normalizeTimeString('06:30')).toBe('06:30:00');
    expect(timeToSeconds('12:15:30')).toBe(12 * 3600 + 15 * 60 + 30);
    expect(formatDateAndTimeParts('2026-12-19 08:05:09')).toEqual({
      fecha: '19/12/2026',
      hora: '08:05:09',
    });
  });
});

describe('JWT HS256 helpers', () => {
  beforeEach(() => {
    resetEnvCache();
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/postgres';
    process.env.JWT_SECRET = 'ComedorUniTestJwtSecretKey2026Seguro32Chars';
  });

  it('signs and verifies claims expected by comedorUNI-Frontend', async () => {
    const token = await signUserToken({
      username: 'admin_test',
      rol: 'ADMINISTRADOR',
      nombre: 'Admin',
      apellido: 'UNI',
    });

    const claims = await verifyUserToken(token);
    expect(claims.sub).toBe('admin_test');
    expect(claims.rol).toBe('ADMINISTRADOR');
    expect(claims.nombre).toBe('Admin');
    expect(claims.apellido).toBe('UNI');
  });

  it('rejects tampered tokens', async () => {
    const token = await signUserToken({
      username: 'op',
      rol: 'USUARIO',
      nombre: 'Op',
      apellido: 'UNI',
    });
    const parts = token.split('.');
    const tampered = `${parts[0]}.${parts[1]}.invalid_sig`;
    await expect(verifyUserToken(tampered)).rejects.toThrow();
  });
});

describe('Postgres error mapping', () => {
  it('maps 23505 and 23503 to 409 ConflictError', () => {
    const uniqueErr = mapPostgresError({ code: '23505', constraint_name: 'uq_test' });
    expect(uniqueErr?.status).toBe(409);
    expect(uniqueErr?.code).toBe('UNIQUE_VIOLATION');

    const fkErr = mapPostgresError({ code: '23503', constraint_name: 'fk_test' });
    expect(fkErr?.status).toBe(409);
    expect(fkErr?.code).toBe('FK_VIOLATION');
  });
});
