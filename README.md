# Gobernanza UNI — Plataforma Integral de Servicios Universitarios

Monorepo oficial desplegado **exclusivamente en Render** para todos los servicios universitarios (**Comedor**, **Transportes / La Burra**, **Centro Médico**, **Matrícula**):

- **1 sola base de datos PostgreSQL en Render** (`gobernanza-db`, PostgreSQL 17) dividida en **esquemas lógicos aislados** (`core`, `audit`, `comedor`, `historico_scanneruni`, `transportes`, `centro_medico`, más `public` operativo actual de Comedor).
- **Tiempo real nativo por Server-Sent Events (SSE)** servido por `gobernanza-api` (`/api/realtime/stream`).
- **Sincronización diaria centralizada contra DIRCE** (`apps/api/src/core/dirce-sync/` + `.github/workflows/dirce-daily-sync.yml`).
- **1 ERP administrativo independiente por servicio** (`apps/erp-comedor/`, `apps/erp-transportes/`, `apps/erp-centro-medico/`, `apps/erp-core-admin/`).
- **1 solo APK Android para el estudiante** (`apps/mobile-android/` — Kotlin + Jetpack Compose).

## Mapa de carpetas

```text
PROYECTO/
├── .github/workflows/       # Cron diario DIRCE (03:00 AM America/Lima, gratis)
├── contracts/openapi/       # Contratos REST compartidos (core, comedor, transportes, centro-medico)
├── packages/                # Recursos compartidos TS/Web (api-client, design-tokens, shared-utils)
├── database/                # Única BD PostgreSQL (schemas + migrations + seeds sintéticos)
├── apps/
│   ├── api/                 # Backend unificado (Hono + Drizzle + SSE)
│   ├── erp-comedor/         # ERP Comedor (React + Vite + TS)
│   ├── erp-transportes/     # ERP Transportes (La Burra) — scaffold
│   ├── erp-centro-medico/   # ERP Centro Médico — scaffold
│   ├── erp-core-admin/      # Panel TI/Bienestar (DIRCE sync, roles, Rectorado) — scaffold
│   └── mobile-android/      # APK único estudiante (Kotlin 2.5 + Jetpack Compose) — scaffold
├── tests/                   # Contract, acceptance (M01–M96), load-k6 y e2e
└── render.yaml              # Blueprint de infraestructura en Render
```

## Servicios en producción (Render)

| Servicio | Tipo | URL |
| --- | --- | --- |
| `gobernanza-api` | Web Service (Node 24) | `https://gobernanza-api.onrender.com` |
| `erp-comedor` | Static Site (Vite SPA) | `https://erp-comedor.onrender.com` |
| `gobernanza-db` | PostgreSQL 17 | Base interna/externa gestionada en Render |

## Comandos rápidos (local)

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

> **Seguridad:** nunca subir archivos `.env*`, dumps de BD, `*.jks`, `*.keystore` ni datos reales de estudiantes a Git.
