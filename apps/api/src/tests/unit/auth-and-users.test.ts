import { describe, expect, it, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { generateTemporaryPassword } from '../../modules/usuarios/usuarios.routes.js';
import { requireRoles } from '../../middleware/auth.js';
import { globalErrorHandler } from '../../middleware/errorHandler.js';

describe('generateTemporaryPassword', () => {
  it('generates unique 14-character CSPRNG passwords from safe alphabet', () => {
    const p1 = generateTemporaryPassword();
    const p2 = generateTemporaryPassword();

    expect(p1).toHaveLength(14);
    expect(p2).toHaveLength(14);
    expect(p1).not.toBe(p2);
    expect(p1).not.toContain('ENMASCARADO');
  });
});

describe('requireRoles RBAC middleware', () => {
  let app: Hono;

  beforeEach(() => {
    app = new Hono();
    app.onError(globalErrorHandler);
    app.use('/admin/*', async (c, next) => {
      c.set('authUser', {
        id: 2,
        username: 'operador',
        rol: 'USUARIO',
        nombre: 'Op',
        apellido: 'Test',
      });
      await next();
    });
    app.get('/admin/secret', requireRoles('ADMINISTRADOR'), (c) => c.json({ ok: true }));
    app.get('/admin/shared', requireRoles('ADMINISTRADOR', 'USUARIO'), (c) => c.json({ ok: true }));
  });

  it('returns 403 when USUARIO accesses ADMINISTRADOR-only route', async () => {
    const res = await app.request('/admin/secret');
    expect(res.status).toBe(403);
  });

  it('allows USUARIO on shared route', async () => {
    const res = await app.request('/admin/shared');
    expect(res.status).toBe(200);
  });
});
