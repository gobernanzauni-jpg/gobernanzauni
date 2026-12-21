-- =============================================================================
-- Gobernanza UNI — Inicialización de esquemas multi-servicio (IDEMPOTENTE)
-- NO modifica ni elimina tablas existentes en public.* ni historico_scanneruni.*
-- Ejecutar en Render PostgreSQL DESPUÉS de restaurar el dump de Supabase.
-- =============================================================================

CREATE SCHEMA IF NOT EXISTS core;
CREATE SCHEMA IF NOT EXISTS audit;
CREATE SCHEMA IF NOT EXISTS comedor;
CREATE SCHEMA IF NOT EXISTS transportes;
CREATE SCHEMA IF NOT EXISTS centro_medico;

-- -----------------------------------------------------------------------------
-- 1. CORE: Periodos académicos, lotes DIRCE, condiciones oficiales y elegibilidad
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS core.academic_period (
  id         BIGSERIAL PRIMARY KEY,
  code       VARCHAR(32) NOT NULL UNIQUE,      -- Ej: 2026-1, 2026-2
  starts_on  DATE NOT NULL,
  ends_on    DATE NOT NULL,
  active     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ends_on >= starts_on)
);

CREATE TABLE IF NOT EXISTS core.dirce_sync_batch (
  id              BIGSERIAL PRIMARY KEY,
  source          VARCHAR(32) NOT NULL,        -- EXCEL | DIRCE_API
  status          VARCHAR(24) NOT NULL,        -- RUNNING | VALIDATED | APPLIED | REJECTED | FAILED
  total_received  INTEGER NOT NULL DEFAULT 0,
  total_applied   INTEGER NOT NULL DEFAULT 0,
  total_errors    INTEGER NOT NULL DEFAULT 0,
  checksum        VARCHAR(128),
  summary         JSONB NOT NULL DEFAULT '{}'::jsonb,
  started_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at     TIMESTAMPTZ,
  triggered_by    VARCHAR(120)
);

-- Foto académica oficial proveniente de DIRCE (NO editable desde ERPs de servicio)
CREATE TABLE IF NOT EXISTS core.student_condition (
  id               BIGSERIAL PRIMARY KEY,
  student_code     VARCHAR(32) NOT NULL,       -- Vincula a public.alumno.cod_alumno / futuro core.student
  period_id        BIGINT NOT NULL REFERENCES core.academic_period(id),
  academic_status  VARCHAR(40) NOT NULL,       -- MATRICULADO | EGRESADO | RESERVA | NO_MATRICULADO
  is_resident      BOOLEAN NOT NULL DEFAULT FALSE,
  is_scholarship   BOOLEAN NOT NULL DEFAULT FALSE,
  credits          INTEGER,
  raw_flags        JSONB NOT NULL DEFAULT '{}'::jsonb,
  sync_batch_id    BIGINT REFERENCES core.dirce_sync_batch(id),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_code, period_id)
);

-- Elegibilidad independiente por servicio (COMEDOR | TRANSPORTES | CENTRO_MEDICO | MATRICULA)
CREATE TABLE IF NOT EXISTS core.module_eligibility (
  id               BIGSERIAL PRIMARY KEY,
  student_code     VARCHAR(32) NOT NULL,
  period_id        BIGINT NOT NULL REFERENCES core.academic_period(id),
  module_code      VARCHAR(32) NOT NULL,       -- COMEDOR | TRANSPORTES | CENTRO_MEDICO | MATRICULA
  status           VARCHAR(24) NOT NULL,       -- ELIGIBLE | BLOCKED | REVIEW
  reason           TEXT,
  source           VARCHAR(32) NOT NULL,       -- DIRCE_RULE | SERVICE_RULE | MANUAL_OVERRIDE
  effective_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at       TIMESTAMPTZ,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_code, period_id, module_code)
);

-- Flags globales para activar/ocultar módulos en el APK único
CREATE TABLE IF NOT EXISTS core.module_flag (
  module_code      VARCHAR(32) PRIMARY KEY,
  display_name     VARCHAR(80) NOT NULL,
  availability     VARCHAR(24) NOT NULL,       -- ACTIVE | COMING_SOON | MAINTENANCE | DISABLED
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO core.module_flag (module_code, display_name, availability)
VALUES
  ('COMEDOR',       'Comedor UNI',            'ACTIVE'),
  ('TRANSPORTES',   'La Burra (Transportes)', 'COMING_SOON'),
  ('CENTRO_MEDICO', 'Centro Médico',          'COMING_SOON'),
  ('MATRICULA',     'Matrícula',              'COMING_SOON')
ON CONFLICT (module_code) DO NOTHING;

-- Roles administrativos aislados por ámbito
CREATE TABLE IF NOT EXISTS core.role_grant (
  id           BIGSERIAL PRIMARY KEY,
  actor_id     VARCHAR(80) NOT NULL,
  role_code    VARCHAR(48) NOT NULL,           -- CORE_TI_ADMIN | COMEDOR_ADMIN | COMEDOR_OPERATOR | TRANSPORTE_ADMIN | MEDICO_ADMIN
  scope_area   VARCHAR(48),
  status       VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
  starts_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ends_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Avisos, lecturas, dispositivos push (FCM) y mensaje del Rectorado
CREATE TABLE IF NOT EXISTS core.notice (
  id             BIGSERIAL PRIMARY KEY,
  module_code    VARCHAR(32),
  recipient_code VARCHAR(32),                  -- NULL = aviso general
  title          VARCHAR(160) NOT NULL,
  body           TEXT NOT NULL,
  target_route   VARCHAR(120),
  dedupe_key     VARCHAR(160) UNIQUE,
  published_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS core.notice_read (
  notice_id    BIGINT NOT NULL REFERENCES core.notice(id) ON DELETE CASCADE,
  student_code VARCHAR(32) NOT NULL,
  read_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (notice_id, student_code)
);

CREATE TABLE IF NOT EXISTS core.device_registration (
  id           BIGSERIAL PRIMARY KEY,
  student_code VARCHAR(32) NOT NULL,
  device_id    VARCHAR(120) NOT NULL,
  platform     VARCHAR(24) NOT NULL,           -- ANDROID | IOS
  push_token   TEXT,
  active       BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_code, device_id)
);

CREATE TABLE IF NOT EXISTS core.institutional_message (
  id           BIGSERIAL PRIMARY KEY,
  title        VARCHAR(160) NOT NULL,
  body         TEXT NOT NULL,
  audio_url    TEXT,
  status       VARCHAR(24) NOT NULL DEFAULT 'DRAFT', -- DRAFT | PUBLISHED | ARCHIVED
  published_at TIMESTAMPTZ
);

-- -----------------------------------------------------------------------------
-- 2. AUDIT: Auditoría append-only, Idempotency-Key y Outbox para push/eventos
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit.audit_event (
  id             BIGSERIAL PRIMARY KEY,
  actor_id       VARCHAR(80),
  module_code    VARCHAR(32),
  action         VARCHAR(80) NOT NULL,
  target_type    VARCHAR(80),
  target_id      VARCHAR(120),
  before_state   JSONB,
  after_state    JSONB,
  reason         TEXT,
  correlation_id VARCHAR(120),
  occurred_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit.operation_request (
  id              BIGSERIAL PRIMARY KEY,
  actor_id        VARCHAR(80) NOT NULL,
  operation       VARCHAR(80) NOT NULL,
  idempotency_key VARCHAR(160) NOT NULL,
  request_hash    VARCHAR(128) NOT NULL,
  status          VARCHAR(24) NOT NULL,        -- PENDING | COMPLETED | FAILED
  result_ref      JSONB,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (actor_id, operation, idempotency_key)
);

CREATE TABLE IF NOT EXISTS audit.outbox_event (
  id                BIGSERIAL PRIMARY KEY,
  event_type        VARCHAR(80) NOT NULL,
  aggregate_id      VARCHAR(120) NOT NULL,
  aggregate_version INTEGER NOT NULL DEFAULT 1,
  dedupe_key        VARCHAR(160) NOT NULL UNIQUE,
  payload           JSONB NOT NULL,
  state             VARCHAR(24) NOT NULL DEFAULT 'PENDING', -- PENDING | SENT | FAILED
  attempts          INTEGER NOT NULL DEFAULT 0,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at      TIMESTAMPTZ
);

-- Índices recomendados
CREATE INDEX IF NOT EXISTS idx_student_condition_period ON core.student_condition (period_id, academic_status);
CREATE INDEX IF NOT EXISTS idx_module_eligibility_lookup ON core.module_eligibility (student_code, module_code, status);
CREATE INDEX IF NOT EXISTS idx_notice_published ON core.notice (published_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_event_occurred ON audit.audit_event (occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_outbox_pending ON audit.outbox_event (state, created_at) WHERE state = 'PENDING';
