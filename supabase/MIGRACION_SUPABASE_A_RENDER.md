# Migración segura de Supabase PostgreSQL → Render PostgreSQL (`gobernanza-db`)

## Datos verificados en Supabase (`uixwytkawikapgqefmdq`, 21/12/2026)

- Tamaño total: **301 MB** (entra en Render PostgreSQL Free de 1 GB, aunque **expira a los 30 días** si no se pasa a plan de pago).
- Filas principales a migrar (~2.06 millones de registros):
  - `public.ticket_alumno`: ~1,042,360
  - `public.historial_ticket`: ~800,287
  - `public.racion`: ~74,020
  - `historico_scanneruni.demanda_diaria_facultad`: ~52,009
  - `public.turno_programado`: ~37,010
  - `public.alumno`: ~30,665
  - `historico_scanneruni.demanda_diaria_hora`: ~13,094
  - `public.programacion_area`: ~7,402
  - `public.programacion_servicio`: ~3,701
  - `historico_scanneruni.programacion_diaria`: ~3,701
  - `historico_scanneruni.demanda_mensual_area_turno`: ~3,017
  - `public.sanciones`: ~303

## Procedimiento seguro (NO subir el dump a Git)

```powershell
# 1) Exportar esquemas public + historico_scanneruni desde Supabase (conexión directa/session)
pg_dump "$env:SUPABASE_DIRECT_URL" `
  --schema=public --schema=historico_scanneruni `
  --no-owner --no-privileges --format=custom `
  --file="C:\backups\supabase_comedor_20261221.dump"

# 2) Restaurar en Render PostgreSQL (External Database URL de gobernanza-db)
pg_restore --dbname="$env:RENDER_EXTERNAL_DATABASE_URL" `
  --no-owner --no-privileges --clean --if-exists `
  "C:\backups\supabase_comedor_20261221.dump"

# 3) Crear los nuevos esquemas multi-servicio (core, audit, comedor, transportes, centro_medico)
psql "$env:RENDER_EXTERNAL_DATABASE_URL" -f "supabase/migrations/20261221000001_init_gobernanza_schemas.sql"

# 4) Verificar conteos exactos ANTES de tocar Supabase o Vercel
psql "$env:RENDER_EXTERNAL_DATABASE_URL" -c "SELECT schemaname, relname, n_live_tup FROM pg_stat_user_tables ORDER BY n_live_tup DESC;"
```

## Checklist ANTES de eliminar Supabase o Vercel

- [ ] `gobernanza-db`, `gobernanza-api` y `erp-comedor` en verde en Render.
- [ ] Conteo exacto de filas coincide 100% entre Supabase y Render Postgres.
- [ ] Login, programación, recepción, histórico y reportes verificados en `https://erp-comedor.onrender.com`.
- [ ] Reemplazar Supabase Realtime Broadcast (`apps/erp-comedor/src/utils/realtimeClient.ts` y `apps/api/src/lib/realtime.ts`) por SSE / WebSocket / polling en `gobernanza-api`.
- [ ] Respaldo cifrado local/externo guardado de `supabase_comedor_20261221.dump`.
- [ ] Solo entonces eliminar los proyectos de **Supabase** y **Vercel**.
