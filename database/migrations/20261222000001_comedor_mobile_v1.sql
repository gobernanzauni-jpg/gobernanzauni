-- =============================================================================
-- Gobernanza UNI — Migración Comedor + Auth Estudiante v1 (IDEMPOTENTE)
-- Alinea public.* + core.* + audit.* + comedor.* para ERP Comedor y App Android
-- NO elimina ni trunca datos históricos existentes.
-- =============================================================================

CREATE SCHEMA IF NOT EXISTS core;
CREATE SCHEMA IF NOT EXISTS audit;
CREATE SCHEMA IF NOT EXISTS comedor;

-- 1. Periodos académicos (distinción estricta entre 2026-I, 2026-II, etc.)
INSERT INTO core.academic_period (code, starts_on, ends_on, active)
VALUES
  ('2026-I',  '2026-03-01', '2026-07-31', TRUE),
  ('2026-II', '2026-08-01', '2026-12-31', FALSE)
ON CONFLICT (code) DO NOTHING;

-- 2. Extensiones en public.alumno (datos Excel 2026-I + auth móvil 1 sesión)
ALTER TABLE public.alumno
  ADD COLUMN IF NOT EXISTS dni                VARCHAR(15),
  ADD COLUMN IF NOT EXISTS celular            VARCHAR(20),
  ADD COLUMN IF NOT EXISTS correo_alternativo VARCHAR(150),
  ADD COLUMN IF NOT EXISTS password_hash      VARCHAR(255),
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS ciclo              SMALLINT,
  ADD COLUMN IF NOT EXISTS active_session_jti VARCHAR(64),
  ADD COLUMN IF NOT EXISTS updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- 3. Pase Libre global (cualquier área): permitir id_area NULL
ALTER TABLE public.pase_libre
  ALTER COLUMN id_area DROP NOT NULL;

-- 4. Programación: periodo, bolsa turno_libre (cancelaciones + sobrantes) y flag activo
ALTER TABLE public.programacion_servicio
  ADD COLUMN IF NOT EXISTS period_id               BIGINT REFERENCES core.academic_period(id),
  ADD COLUMN IF NOT EXISTS raciones_turno_libre    INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS turno_libre_activo      BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS turno_libre_activado_at TIMESTAMPTZ;

-- 5. Ticket alumno: QR único diario/versión, cambio único de turno/área y cancelación
ALTER TABLE public.ticket_alumno
  ADD COLUMN IF NOT EXISTS qr_token           VARCHAR(64),
  ADD COLUMN IF NOT EXISTS qr_version         INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS cambio_turno_count SMALLINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS id_area_original   INTEGER REFERENCES public.area_recepcion(id),
  ADD COLUMN IF NOT EXISTS id_turno_original  INTEGER REFERENCES public.turno_programado(id),
  ADD COLUMN IF NOT EXISTS canceled_at        TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS idx_ticket_alumno_qr_token
  ON public.ticket_alumno (qr_token)
  WHERE qr_token IS NOT NULL;

-- 6. Nuevos estados de ticket (sin colisionar con IDs 1..7 existentes)
INSERT INTO public.estado_ticket (id, estado)
SELECT 8, 'Cancelado a tiempo'
WHERE NOT EXISTS (SELECT 1 FROM public.estado_ticket WHERE id = 8);

INSERT INTO public.estado_ticket (id, estado)
SELECT 9, 'Inasistencia'
WHERE NOT EXISTS (SELECT 1 FROM public.estado_ticket WHERE id = 9);

-- Sincronizar secuencias por si el dump restaurado dejó valores iniciales
SELECT setval(pg_get_serial_sequence('public.estado_ticket', 'id'), GREATEST((SELECT COALESCE(MAX(id), 1) FROM public.estado_ticket), 9));
SELECT setval(pg_get_serial_sequence('public.area_recepcion', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.area_recepcion));
SELECT setval(pg_get_serial_sequence('public.especialidad', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.especialidad));
SELECT setval(pg_get_serial_sequence('public.alumno', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.alumno));
SELECT setval(pg_get_serial_sequence('public.programacion_servicio', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.programacion_servicio));
SELECT setval(pg_get_serial_sequence('public.menu_diario', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.menu_diario));
SELECT setval(pg_get_serial_sequence('public.turno_programado', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.turno_programado));
SELECT setval(pg_get_serial_sequence('public.racion', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.racion));
SELECT setval(pg_get_serial_sequence('public.ticket_alumno', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.ticket_alumno));
SELECT setval(pg_get_serial_sequence('public.historial_ticket', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.historial_ticket));

-- 7. Área independiente para Residentes (excluida de turnos regulares)
INSERT INTO public.area_recepcion (area, capacidad, activo)
SELECT 'PUNTO RESIDENCIA', NULL, TRUE
WHERE NOT EXISTS (
  SELECT 1 FROM public.area_recepcion WHERE UPPER(area) = 'PUNTO RESIDENCIA'
);

-- 8. Especialidades nuevas presentes en el Excel 2026-I
INSERT INTO public.especialidad (especialidad, codigo, id_facultad)
SELECT 'Urbanismo', 'A2', f.id
FROM public.facultad f
WHERE UPPER(f.abreviatura) = 'FAUA'
  AND NOT EXISTS (
    SELECT 1 FROM public.especialidad e
    WHERE e.id_facultad = f.id AND LOWER(e.especialidad) = 'urbanismo'
  );

INSERT INTO public.especialidad (especialidad, codigo, id_facultad)
SELECT 'Ingeniería de Inteligencia Artificial', 'I4', f.id
FROM public.facultad f
WHERE UPPER(f.abreviatura) = 'FIIS'
  AND NOT EXISTS (
    SELECT 1 FROM public.especialidad e
    WHERE e.id_facultad = f.id AND LOWER(e.especialidad) LIKE '%inteligencia artificial%'
  );

INSERT INTO public.especialidad (especialidad, codigo, id_facultad)
SELECT 'Ingeniería Biomédica', 'L5', f.id
FROM public.facultad f
WHERE UPPER(f.abreviatura) = 'FIEE'
  AND NOT EXISTS (
    SELECT 1 FROM public.especialidad e
    WHERE e.id_facultad = f.id AND LOWER(e.especialidad) LIKE '%biom%dica%'
  );

-- 9. DDL versionado para public.pase_manual_state (ya usado por raciones.service.ts)
CREATE TABLE IF NOT EXISTS public.pase_manual_state (
  id_programacion INTEGER NOT NULL REFERENCES public.programacion_servicio(id),
  id_area         INTEGER NOT NULL REFERENCES public.area_recepcion(id),
  cantidad        INTEGER NOT NULL DEFAULT 0,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id_programacion, id_area)
);

-- 10. Configuración dinámica de políticas del Comedor (editable en ERP)
CREATE TABLE IF NOT EXISTS comedor.service_policy (
  id_tipo_servicio        INTEGER PRIMARY KEY REFERENCES public.tipo_servicio(id),
  requiere_reserva        BOOLEAN NOT NULL DEFAULT TRUE,
  minutos_apertura_sala   INTEGER NOT NULL DEFAULT 10,
  max_activos_sala        INTEGER NOT NULL DEFAULT 50,
  ttl_seleccion_seg       INTEGER NOT NULL DEFAULT 120,
  hora_inicio_reserva     TIME NOT NULL DEFAULT '07:00:00',
  hora_fin_reserva        TIME NOT NULL DEFAULT '10:59:59',
  hora_inicio_servicio    TIME NOT NULL DEFAULT '12:00:00',
  hora_fin_servicio       TIME NOT NULL DEFAULT '14:30:00',
  hora_inicio_cambio      TIME NOT NULL DEFAULT '07:00:00',
  hora_fin_cambio         TIME NOT NULL DEFAULT '11:00:00',
  hora_inicio_cancelacion TIME NOT NULL DEFAULT '07:00:00',
  hora_fin_cancelacion    TIME NOT NULL DEFAULT '11:00:00',
  max_cambios_turno       SMALLINT NOT NULL DEFAULT 1,
  hora_inicio_turno_libre TIME,
  habilitar_sanciones     BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO comedor.service_policy (
  id_tipo_servicio, requiere_reserva, minutos_apertura_sala, max_activos_sala, ttl_seleccion_seg,
  hora_inicio_reserva, hora_fin_reserva, hora_inicio_servicio, hora_fin_servicio,
  hora_inicio_cambio, hora_fin_cambio, hora_inicio_cancelacion, hora_fin_cancelacion,
  max_cambios_turno, hora_inicio_turno_libre, habilitar_sanciones
)
SELECT
  ts.id,
  CASE WHEN LOWER(ts.nombre) LIKE '%desayuno%' THEN FALSE ELSE TRUE END,
  10,
  50,
  120,
  CASE
    WHEN LOWER(ts.nombre) LIKE '%cena%' THEN '14:00:00'::time
    WHEN LOWER(ts.nombre) LIKE '%desayuno%' THEN '06:30:00'::time
    ELSE '07:00:00'::time
  END,
  CASE
    WHEN LOWER(ts.nombre) LIKE '%cena%' THEN '16:00:00'::time
    WHEN LOWER(ts.nombre) LIKE '%desayuno%' THEN '09:00:00'::time
    ELSE '11:00:00'::time
  END,
  CASE
    WHEN LOWER(ts.nombre) LIKE '%cena%' THEN '17:00:00'::time
    WHEN LOWER(ts.nombre) LIKE '%desayuno%' THEN '06:30:00'::time
    ELSE '12:00:00'::time
  END,
  CASE
    WHEN LOWER(ts.nombre) LIKE '%cena%' THEN '18:00:00'::time
    WHEN LOWER(ts.nombre) LIKE '%desayuno%' THEN '09:00:00'::time
    ELSE '14:30:00'::time
  END,
  CASE
    WHEN LOWER(ts.nombre) LIKE '%cena%' THEN '14:00:00'::time
    WHEN LOWER(ts.nombre) LIKE '%desayuno%' THEN '06:30:00'::time
    ELSE '07:00:00'::time
  END,
  CASE
    WHEN LOWER(ts.nombre) LIKE '%cena%' THEN '16:00:00'::time
    WHEN LOWER(ts.nombre) LIKE '%desayuno%' THEN '06:30:00'::time
    ELSE '11:00:00'::time
  END,
  CASE
    WHEN LOWER(ts.nombre) LIKE '%cena%' THEN '14:00:00'::time
    WHEN LOWER(ts.nombre) LIKE '%desayuno%' THEN '06:30:00'::time
    ELSE '07:00:00'::time
  END,
  CASE
    WHEN LOWER(ts.nombre) LIKE '%cena%' THEN '16:00:00'::time
    WHEN LOWER(ts.nombre) LIKE '%desayuno%' THEN '06:30:00'::time
    ELSE '11:00:00'::time
  END,
  1,
  CASE
    WHEN LOWER(ts.nombre) LIKE '%cena%' THEN '17:45:00'::time
    WHEN LOWER(ts.nombre) LIKE '%desayuno%' THEN NULL
    ELSE '14:10:00'::time
  END,
  FALSE
FROM public.tipo_servicio ts
ON CONFLICT (id_tipo_servicio) DO NOTHING;

-- 11. Sala de espera con ventana deslizante (50 activos simultáneos)
CREATE TABLE IF NOT EXISTS comedor.queue_entry (
  id              BIGSERIAL PRIMARY KEY,
  id_programacion INTEGER NOT NULL REFERENCES public.programacion_servicio(id) ON DELETE CASCADE,
  id_alumno       INTEGER NOT NULL REFERENCES public.alumno(id) ON DELETE CASCADE,
  seq_order       BIGSERIAL NOT NULL,
  status          VARCHAR(20) NOT NULL DEFAULT 'WAITING'
                  CHECK (status IN ('WAITING', 'ADMITTED', 'RESERVED', 'EXPIRED', 'LEFT')),
  joined_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  admitted_at     TIMESTAMPTZ,
  expires_at      TIMESTAMPTZ,
  lease_token     VARCHAR(64),
  UNIQUE (id_programacion, id_alumno)
);

CREATE INDEX IF NOT EXISTS idx_queue_entry_prog_status_seq
  ON comedor.queue_entry (id_programacion, status, seq_order);

CREATE INDEX IF NOT EXISTS idx_queue_entry_admitted_exp
  ON comedor.queue_entry (id_programacion, expires_at)
  WHERE status = 'ADMITTED';

-- 12. Menú estructurado preliminar (compatible con App Android y futuro integrador)
CREATE TABLE IF NOT EXISTS comedor.menu_item (
  id        BIGSERIAL PRIMARY KEY,
  id_menu   INTEGER NOT NULL REFERENCES public.menu_diario(id) ON DELETE CASCADE,
  tipo      VARCHAR(32) NOT NULL, -- Entrada | Segundo | Bebida | Refresco | Postre | Pan | Fruta
  nombre    VARCHAR(180) NOT NULL,
  porcion   VARCHAR(80) NOT NULL DEFAULT '',
  kcal      INTEGER NOT NULL DEFAULT 0,
  alergenos VARCHAR(180) NOT NULL DEFAULT '',
  orden     SMALLINT NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_menu_item_menu ON comedor.menu_item (id_menu, orden);

-- 13. Estado operativo por día (feriados / cerrado / normal)
CREATE TABLE IF NOT EXISTS comedor.service_day_status (
  fecha      DATE PRIMARY KEY,
  period_id  BIGINT REFERENCES core.academic_period(id),
  estado     VARCHAR(24) NOT NULL DEFAULT 'NORMAL'
             CHECK (estado IN ('NORMAL', 'FERIADO', 'SIN_SERVICIO')),
  nota       TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Índices de rendimiento adicionales
CREATE INDEX IF NOT EXISTS idx_prog_period_fecha ON public.programacion_servicio (period_id, fecha_programacion);
CREATE INDEX IF NOT EXISTS idx_ticket_alumno_alumno_estado ON public.ticket_alumno (id_alumno, id_estado);
