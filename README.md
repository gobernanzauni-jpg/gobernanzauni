# Gobernanza UNI — Plataforma Integral de Servicios Universitarios

Estructura monorepo profesional para todos los servicios universitarios (**Comedor**, **Transportes / La Burra**, **Centro Médico**, futuros módulos) con:

- **1 sola base de datos PostgreSQL** (Supabase) dividida en **esquemas lógicos aislados** (`core`, `audit`, `comedor`, `historico_scanneruni`, `transportes`, `centro_medico`).
- **Sincronización diaria centralizada contra DIRCE** (`apps/api/src/core/dirce-sync/`): la condición académica oficial de DIRCE vive en `core.student_condition` y cada servicio calcula su propia elegibilidad en `core.module_eligibility`.
- **1 ERP administrativo independiente por servicio** (`apps/erp-comedor/`, `apps/erp-transportes/`, `apps/erp-centro-medico/`, `apps/erp-core-admin/`).
- **1 solo APK Android para el estudiante** (`apps/mobile-android/` — Kotlin + Jetpack Compose).

## Mapa de carpetas

```text
PROYECTO/
├── contracts/openapi/       # Contratos REST compartidos (core, comedor, transportes, centro-medico)
├── packages/                # Recursos compartidos TS/Web (api-client, design-tokens, shared-utils)
├── supabase/                # Única BD PostgreSQL (esquemas separados + migrations + seeds sintéticos)
├── apps/
│   ├── api/                 # Backend unificado (base real: comedorUNI-API / Hono + Drizzle)
│   ├── erp-comedor/         # ERP Comedor (base real: comedorUNI-Frontend / React + Vite)
│   ├── erp-transportes/     # ERP Transportes (La Burra) — scaffold
│   ├── erp-centro-medico/   # ERP Centro Médico — scaffold
│   ├── erp-core-admin/      # Panel TI/Bienestar (DIRCE sync, roles, Rectorado) — scaffold
│   └── mobile-android/      # APK único estudiante (Kotlin 2.5 + Jetpack Compose) — scaffold
└── tests/                   # Contract, acceptance (M01–M96), load-k6 y e2e
```

## Comandos rápidos (estado actual: Comedor ERP)

```powershell
# API (puerto 8080)
npm.cmd run dev:api

# ERP Comedor (puerto 5173)
npm.cmd run dev:comedor

# Verificación
npm.cmd run test:api
npm.cmd run build:api
npm.cmd run build:comedor
```

> **Nota de Vercel:** `apps/api` y `apps/erp-comedor` conservan su propio `pnpm-lock.yaml` para compatibilidad directa con Vercel Services (`vercel.json`) sin conflictos de lockfile. No agregar un `pnpm-workspace.yaml` en la raíz hasta migrar el pipeline de despliegue.
>
> **Secretos locales:** completar los 3 valores marcados como `[SENSITIVE]` en `apps/api/.env.local` (`DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`) desde el panel de Vercel o Supabase. Nunca subir `.env*` ni datos reales de alumnos a Git.
