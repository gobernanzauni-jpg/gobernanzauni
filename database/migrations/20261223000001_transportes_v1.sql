-- =============================================================================
-- Migration: 20261223000001_transportes_v1.sql
-- Módulo: Transporte ("La Burra") — v4 Final
-- Reglas clave:
--   - Sin reservas, sin ticket de noche, sin sala/lista de espera, sin llamado.
--   - Ingreso (IDA) y retorno (RETORNO) operan por orden de llegada.
--   - Validación QR opaco firmado o código de barras 1D del carné UNI.
--   - Aforo informativo / de seguimiento (no bloquea el abordaje).
--   - Reutiliza public.alumno, public.usuarios, core.academic_period,
--     core.module_eligibility, core.role_grant, core.device_registration y audit.*.
-- =============================================================================

CREATE SCHEMA IF NOT EXISTS transportes;

-- 1. Parámetros dinámicos (cero valores hardcodeados en ERP/App)
CREATE TABLE IF NOT EXISTS transportes.parametro (
  key         VARCHAR(64) PRIMARY KEY,
  value       VARCHAR(160) NOT NULL,
  description VARCHAR(240) NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO transportes.parametro (key, value, description) VALUES
  ('umbral_sin_senal_seg', '60',    'Segundos sin ping GPS antes de marcar unidad SIN_SEÑAL'),
  ('retencion_gps_dias',   '45',    'Días de conservación del histórico de posiciones GPS'),
  ('cache_live_ttl_seg',   '3',     'TTL en segundos del caché de posición en vivo'),
  ('cache_rutas_ttl_seg',  '60',    'TTL en segundos del caché de catálogo de rutas'),
  ('qr_ttl_seg',           '120',   'Duración en segundos del QR opaco firmado de abordaje'),
  ('allow_offline_scan',   'false', 'Permitir registro offline en equipo designado'),
  ('hora_corte_nocturno',  '22:00', 'Hora límite referencial de cierre operativo en Lima')
ON CONFLICT (key) DO NOTHING;

-- 2. Rutas maestras
CREATE TABLE IF NOT EXISTS transportes.ruta (
  id         SERIAL PRIMARY KEY,
  slug       VARCHAR(48) NOT NULL UNIQUE,
  name       VARCHAR(80) NOT NULL,
  zone       VARCHAR(120) NOT NULL DEFAULT '',
  color_hex  VARCHAR(9) NOT NULL DEFAULT '#7A1610',
  version    INTEGER NOT NULL DEFAULT 1,
  active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Maestro geográfico de paraderos (reutilizable entre rutas)
CREATE TABLE IF NOT EXISTS transportes.paradero (
  id                SERIAL PRIMARY KEY,
  name              VARCHAR(120) NOT NULL,
  lat               DOUBLE PRECISION NOT NULL,
  lon               DOUBLE PRECISION NOT NULL,
  geofence_radius_m INTEGER NOT NULL DEFAULT 60,
  reference         VARCHAR(200),
  active            BOOLEAN NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_paradero_lat CHECK (lat BETWEEN -90 AND 90),
  CONSTRAINT chk_paradero_lon CHECK (lon BETWEEN -180 AND 180),
  CONSTRAINT chk_paradero_radius CHECK (geofence_radius_m BETWEEN 10 AND 1000)
);
CREATE INDEX IF NOT EXISTS idx_transportes_paradero_name ON transportes.paradero (LOWER(name));

-- 4. Variantes por sentido (IDA = ingreso a UNI, RETORNO = salida desde UNI)
CREATE TABLE IF NOT EXISTS transportes.ruta_sentido (
  id                    SERIAL PRIMARY KEY,
  ruta_id               INTEGER NOT NULL REFERENCES transportes.ruta(id) ON DELETE CASCADE,
  direction             VARCHAR(10) NOT NULL,
  punto_uni             VARCHAR(100) NOT NULL DEFAULT 'Coliseo UNI',
  hora_partida          TIME NOT NULL,
  horario_por_confirmar BOOLEAN NOT NULL DEFAULT FALSE,
  nota_horario          VARCHAR(200),
  polyline_json         JSONB NOT NULL DEFAULT '[]'::jsonb,
  distance_km           DOUBLE PRECISION NOT NULL DEFAULT 0,
  estimated_min         INTEGER NOT NULL DEFAULT 0,
  active                BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_rs_direction CHECK (direction IN ('IDA', 'RETORNO')),
  CONSTRAINT uq_ruta_sentido UNIQUE (ruta_id, direction)
);

-- 5. Secuencia ordenada de paraderos por variante
CREATE TABLE IF NOT EXISTS transportes.ruta_paradero (
  id                 SERIAL PRIMARY KEY,
  ruta_sentido_id    INTEGER NOT NULL REFERENCES transportes.ruta_sentido(id) ON DELETE CASCADE,
  paradero_id        INTEGER NOT NULL REFERENCES transportes.paradero(id) ON DELETE RESTRICT,
  seq_order          INTEGER NOT NULL,
  minutes_from_start DOUBLE PRECISION NOT NULL DEFAULT 0,
  scheduled_time     TIME,
  active             BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT uq_rp_sentido_seq UNIQUE (ruta_sentido_id, seq_order)
);
CREATE INDEX IF NOT EXISTS idx_transportes_rp_sentido ON transportes.ruta_paradero (ruta_sentido_id, seq_order);

-- 6. Preferencia de ruta y paradero favorito del estudiante (NO es reserva)
CREATE TABLE IF NOT EXISTS transportes.preferencia_estudiante (
  id_alumno   INTEGER PRIMARY KEY REFERENCES public.alumno(id) ON DELETE CASCADE,
  ruta_id     INTEGER REFERENCES transportes.ruta(id) ON DELETE SET NULL,
  paradero_id INTEGER REFERENCES transportes.paradero(id) ON DELETE SET NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Flota de unidades (aforo_referencial es SOLO de seguimiento, nunca bloquea)
CREATE TABLE IF NOT EXISTS transportes.unidad (
  id                SERIAL PRIMARY KEY,
  codigo            VARCHAR(24) NOT NULL UNIQUE,
  placa             VARCHAR(20) NOT NULL UNIQUE,
  aforo_referencial INTEGER NOT NULL DEFAULT 80,
  gps_device_id     VARCHAR(80),
  status            VARCHAR(20) NOT NULL DEFAULT 'ACTIVO',
  active            BOOLEAN NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_unidad_aforo CHECK (aforo_referencial > 0),
  CONSTRAINT chk_unidad_status CHECK (status IN ('ACTIVO', 'MANTENIMIENTO', 'FUERA_SERVICIO'))
);

-- 8. Asignación de unidad/conductor/equipo designado
CREATE TABLE IF NOT EXISTS transportes.asignacion_unidad (
  id                  SERIAL PRIMARY KEY,
  unidad_id           INTEGER NOT NULL REFERENCES transportes.unidad(id) ON DELETE RESTRICT,
  driver_user_id      INTEGER REFERENCES public.usuarios(id) ON DELETE SET NULL,
  equipo_designado_id VARCHAR(100),
  active              BOOLEAN NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Traslado operativo diario (independiente IDA vs RETORNO)
CREATE TABLE IF NOT EXISTS transportes.servicio_traslado (
  id              SERIAL PRIMARY KEY,
  fecha           DATE NOT NULL,
  period_id       INTEGER REFERENCES core.academic_period(id) ON DELETE SET NULL,
  ruta_sentido_id INTEGER NOT NULL REFERENCES transportes.ruta_sentido(id) ON DELETE RESTRICT,
  asignacion_id   INTEGER REFERENCES transportes.asignacion_unidad(id) ON DELETE SET NULL,
  estado_traslado VARCHAR(20) NOT NULL DEFAULT 'programado',
  started_at      TIMESTAMPTZ,
  closed_at       TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_traslado_estado CHECK (
    estado_traslado IN ('programado', 'suspendido', 'en_curso', 'cerrado', 'cancelado')
  )
);
CREATE INDEX IF NOT EXISTS idx_transportes_traslado_fecha ON transportes.servicio_traslado (fecha, ruta_sentido_id);

-- 10. Estado GPS en vivo (hot table: 1 fila por traslado activo)
CREATE TABLE IF NOT EXISTS transportes.posicion_unidad (
  traslado_id       INTEGER PRIMARY KEY REFERENCES transportes.servicio_traslado(id) ON DELETE CASCADE,
  unidad_id         INTEGER NOT NULL REFERENCES transportes.unidad(id) ON DELETE CASCADE,
  lat               DOUBLE PRECISION NOT NULL,
  lon               DOUBLE PRECISION NOT NULL,
  speed_kmh         DOUBLE PRECISION NOT NULL DEFAULT 0,
  heading           DOUBLE PRECISION NOT NULL DEFAULT 0,
  current_stop_id   INTEGER REFERENCES transportes.paradero(id) ON DELETE SET NULL,
  eta_next_stop_sec INTEGER,
  source            VARCHAR(16) NOT NULL DEFAULT 'SIMULATED',
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_pos_source CHECK (source IN ('HARDWARE', 'DRIVER_APP', 'SIMULATED'))
);

-- 11. Histórico de pings GPS (purga configurable por retencion_gps_dias)
CREATE TABLE IF NOT EXISTS transportes.posicion_historico (
  id          BIGSERIAL PRIMARY KEY,
  traslado_id INTEGER NOT NULL REFERENCES transportes.servicio_traslado(id) ON DELETE CASCADE,
  unidad_id   INTEGER NOT NULL REFERENCES transportes.unidad(id) ON DELETE CASCADE,
  lat         DOUBLE PRECISION NOT NULL,
  lon         DOUBLE PRECISION NOT NULL,
  speed_kmh   DOUBLE PRECISION NOT NULL DEFAULT 0,
  heading     DOUBLE PRECISION NOT NULL DEFAULT 0,
  source      VARCHAR(16) NOT NULL DEFAULT 'SIMULATED',
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_transportes_pos_hist ON transportes.posicion_historico (traslado_id, recorded_at DESC);

-- 12. Lecturas de embarque y bajada (QR / código de barras / manual)
CREATE TABLE IF NOT EXISTS transportes.embarque (
  id                BIGSERIAL PRIMARY KEY,
  traslado_id       INTEGER NOT NULL REFERENCES transportes.servicio_traslado(id) ON DELETE RESTRICT,
  id_alumno         INTEGER REFERENCES public.alumno(id) ON DELETE RESTRICT,
  paradero_id       INTEGER REFERENCES transportes.paradero(id) ON DELETE SET NULL,
  tipo              VARCHAR(10) NOT NULL DEFAULT 'SUBIDA',
  metodo            VARCHAR(12) NOT NULL DEFAULT 'QR',
  res_embarque      VARCHAR(10) NOT NULL,
  motivo            VARCHAR(60),
  offline_client_id VARCHAR(80) UNIQUE,
  recorded_by       VARCHAR(80),
  scanned_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_emb_tipo CHECK (tipo IN ('SUBIDA', 'BAJADA')),
  CONSTRAINT chk_emb_metodo CHECK (metodo IN ('QR', 'BARCODE', 'MANUAL')),
  CONSTRAINT chk_emb_res CHECK (res_embarque IN ('verde', 'rojo')),
  CONSTRAINT chk_emb_rojo_motivo CHECK (res_embarque = 'verde' OR motivo IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_emb_subida_verde
  ON transportes.embarque (traslado_id, id_alumno)
  WHERE tipo = 'SUBIDA' AND res_embarque = 'verde' AND id_alumno IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_transportes_emb_traslado ON transportes.embarque (traslado_id, scanned_at DESC);

-- 13. Viajes consolidados del estudiante (subida y bajada real o SIN_REGISTRO)
CREATE TABLE IF NOT EXISTS transportes.viaje_estudiante (
  id                 BIGSERIAL PRIMARY KEY,
  traslado_id        INTEGER NOT NULL REFERENCES transportes.servicio_traslado(id) ON DELETE RESTRICT,
  id_alumno          INTEGER NOT NULL REFERENCES public.alumno(id) ON DELETE RESTRICT,
  subida_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paradero_subida_id INTEGER REFERENCES transportes.paradero(id) ON DELETE SET NULL,
  bajada_at          TIMESTAMPTZ,
  paradero_bajada_id INTEGER REFERENCES transportes.paradero(id) ON DELETE SET NULL,
  tipo_bajada        VARCHAR(16) NOT NULL DEFAULT 'SIN_REGISTRO',
  CONSTRAINT chk_viaje_tipo_bajada CHECK (tipo_bajada IN ('LECTURA', 'MANUAL', 'SIN_REGISTRO')),
  CONSTRAINT uq_viaje_traslado_alumno UNIQUE (traslado_id, id_alumno)
);
CREATE INDEX IF NOT EXISTS idx_transportes_viaje_alumno ON transportes.viaje_estudiante (id_alumno, subida_at DESC);

-- 14. Avisos "Estoy en el paradero" al conductor (informativo)
CREATE TABLE IF NOT EXISTS transportes.aviso_paradero (
  id          BIGSERIAL PRIMARY KEY,
  traslado_id INTEGER NOT NULL REFERENCES transportes.servicio_traslado(id) ON DELETE CASCADE,
  id_alumno   INTEGER NOT NULL REFERENCES public.alumno(id) ON DELETE CASCADE,
  paradero_id INTEGER NOT NULL REFERENCES transportes.paradero(id) ON DELETE CASCADE,
  tipo        VARCHAR(24) NOT NULL DEFAULT 'EN_PARADERO',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. Suspensiones independientes por traslado
CREATE TABLE IF NOT EXISTS transportes.suspension (
  id          SERIAL PRIMARY KEY,
  traslado_id INTEGER NOT NULL REFERENCES transportes.servicio_traslado(id) ON DELETE CASCADE,
  motivo      VARCHAR(240) NOT NULL,
  created_by  VARCHAR(80) NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. Incidencias y reemplazo manual de unidad
CREATE TABLE IF NOT EXISTS transportes.incidencia (
  id                  SERIAL PRIMARY KEY,
  traslado_id         INTEGER NOT NULL REFERENCES transportes.servicio_traslado(id) ON DELETE CASCADE,
  tipo                VARCHAR(24) NOT NULL,
  descripcion         VARCHAR(300) NOT NULL,
  reemplazo_unidad_id INTEGER REFERENCES transportes.unidad(id) ON DELETE SET NULL,
  aprobado_por        VARCHAR(80),
  aprobado_at         TIMESTAMPTZ,
  active              BOOLEAN NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_inc_tipo CHECK (tipo IN ('TRAFICO', 'AVERIA', 'DESVIO', 'RETRASO', 'SOBRE_AFORO', 'OTRO'))
);

-- 17. Avisos por ruta o globales + lectura por estudiante
CREATE TABLE IF NOT EXISTS transportes.aviso (
  id         SERIAL PRIMARY KEY,
  ruta_id    INTEGER REFERENCES transportes.ruta(id) ON DELETE SET NULL,
  titulo     VARCHAR(140) NOT NULL,
  mensaje    TEXT NOT NULL,
  severidad  VARCHAR(16) NOT NULL DEFAULT 'INFO',
  activo     BOOLEAN NOT NULL DEFAULT TRUE,
  created_by VARCHAR(80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_aviso_sev CHECK (severidad IN ('INFO', 'ALERTA', 'URGENTE'))
);

CREATE TABLE IF NOT EXISTS transportes.aviso_leido (
  aviso_id  INTEGER NOT NULL REFERENCES transportes.aviso(id) ON DELETE CASCADE,
  id_alumno INTEGER NOT NULL REFERENCES public.alumno(id) ON DELETE CASCADE,
  leido_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (aviso_id, id_alumno)
);

-- 18. Propuestas de nuevos paraderos enviadas por estudiantes
CREATE TABLE IF NOT EXISTS transportes.propuesta_paradero (
  id         SERIAL PRIMARY KEY,
  id_alumno  INTEGER NOT NULL REFERENCES public.alumno(id) ON DELETE CASCADE,
  ruta_id    INTEGER REFERENCES transportes.ruta(id) ON DELETE SET NULL,
  nombre     VARCHAR(120) NOT NULL,
  referencia VARCHAR(240),
  lat        DOUBLE PRECISION NOT NULL,
  lon        DOUBLE PRECISION NOT NULL,
  estado     VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_prop_estado CHECK (estado IN ('PENDIENTE', 'EN_REVISION', 'APROBADA', 'RECHAZADA'))
);

-- 19. Vista de aforo en vivo (ESTRICTAMENTE INFORMATIVO / SEGUIMIENTO)
CREATE OR REPLACE VIEW transportes.aforo_vivo AS
SELECT
  t.id AS traslado_id,
  t.fecha,
  t.estado_traslado,
  rs.ruta_id,
  rs.direction,
  u.id AS unidad_id,
  u.codigo AS unidad_codigo,
  u.placa AS unidad_placa,
  COALESCE(u.aforo_referencial, 80) AS aforo_referencial,
  COALESCE(cnt.subidas, 0)::int AS ocupacion_actual,
  ROUND(
    (COALESCE(cnt.subidas, 0)::numeric / GREATEST(COALESCE(u.aforo_referencial, 80), 1)) * 100,
    1
  )::double precision AS porcentaje_aforo,
  (COALESCE(cnt.subidas, 0) >= COALESCE(u.aforo_referencial, 80)) AS sobre_aforo
FROM transportes.servicio_traslado t
JOIN transportes.ruta_sentido rs ON rs.id = t.ruta_sentido_id
LEFT JOIN transportes.asignacion_unidad a ON a.id = t.asignacion_id
LEFT JOIN transportes.unidad u ON u.id = a.unidad_id
LEFT JOIN (
  SELECT traslado_id, COUNT(*)::int AS subidas
  FROM transportes.embarque
  WHERE tipo = 'SUBIDA' AND res_embarque = 'verde'
  GROUP BY traslado_id
) cnt ON cnt.traslado_id = t.id;

-- 20. Vista de aforo histórico por ruta / paradero / fecha
CREATE OR REPLACE VIEW transportes.aforo_historico AS
SELECT
  t.fecha,
  rs.ruta_id,
  r.name AS ruta_nombre,
  rs.direction,
  p.id AS paradero_id,
  p.name AS paradero_nombre,
  COUNT(*)::int AS total_subidas
FROM transportes.embarque e
JOIN transportes.servicio_traslado t ON t.id = e.traslado_id
JOIN transportes.ruta_sentido rs ON rs.id = t.ruta_sentido_id
JOIN transportes.ruta r ON r.id = rs.ruta_id
LEFT JOIN transportes.paradero p ON p.id = e.paradero_id
WHERE e.tipo = 'SUBIDA' AND e.res_embarque = 'verde'
GROUP BY t.fecha, rs.ruta_id, r.name, rs.direction, p.id, p.name;

-- 21. Flag de módulo en core.module_flag (se mantiene COMING_SOON hasta validar piloto)
INSERT INTO core.module_flag (module_code, display_name, availability, updated_at)
VALUES ('TRANSPORTES', 'La Burra (Transportes)', 'COMING_SOON', NOW())
ON CONFLICT (module_code) DO NOTHING;
