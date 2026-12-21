# Despliegue de Gobernanza UNI en Render (Blueprint + CLI)

Todo el proyecto en `PROYECTO/` está adaptado para **Render** sin romper la compatibilidad actual con Vercel.

## Servicios incluidos en `render.yaml`

| Servicio | Tipo en Render | Carpeta | Función |
| --- | --- | --- | --- |
| `gobernanza-api` | Web Service (Node 24) | `apps/api` | API Hono + Drizzle (`/api/health` como health check) |
| `erp-comedor` | Static Site (Vite SPA) | `apps/erp-comedor` | ERP administrativo de Comedor (rewrite `/* -> /index.html`) |
| `dirce-daily-sync` | Cron Job (`0 8 * * *` UTC) | `apps/api` | Sincronización diaria DIRCE (**03:00 AM America/Lima**, actualmente en `DRY_RUN`) |

*(Bloques listos y comentados en `render.yaml` para `erp-transportes`, `erp-centro-medico`, `erp-core-admin` y `gobernanza-db` si deciden migrar la BD desde Supabase a Render Postgres).*

## Paso 1: Subir `PROYECTO/` a un repositorio GitHub privado

Render crea Blueprints leyendo un repositorio GitHub/GitLab:

```powershell
cd c:\Users\LAB1_P1_PC-PROFESOR\gobernanza\PROYECTO
git init -b main
git add .
git commit -m "chore: estructura Gobernanza UNI lista para Render"
# Conecta tu repo remoto privado en GitHub:
git remote add origin https://github.com/<TU_ORG>/<TU_REPO>.git
git push -u origin main
```

*(El `.gitignore` ya bloquea `.env*`, `.vercel/`, `supabase/.temp/`, `*.jks`, `*.keystore`, `google-services.json`, `node_modules/` y `dist/`).*

## Paso 2: Validar e iniciar sesión con Render CLI

```powershell
# En una terminal nueva tras instalar winget install -e --id Render.CLI
render login
render blueprints validate .\render.yaml
render whoami
```

## Paso 3: Crear el proyecto en Render (Blueprint)

1. En **Render Dashboard** (tu cuenta abierta) → **New +** → **Blueprint**.
2. Selecciona el repositorio privado de GitHub que subiste en el Paso 1.
3. Render detecta automáticamente `render.yaml` y te pedirá únicamente las variables marcadas con `sync: false`:
   - **`gobernanza-api`:** `DATABASE_URL` (pooler Supabase `:6543`), `CORS_ALLOWED_ORIGINS` (`https://erp-comedor.onrender.com`), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`. (`JWT_SECRET` se autogenera).
   - **`erp-comedor`:** `VITE_API_URL` (`https://gobernanza-api.onrender.com/api`), `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
   - **`dirce-daily-sync`:** `DATABASE_URL` y `JWT_SECRET` (se mantiene en `DIRCE_SYNC_MODE=DRY_RUN`).
4. Haz clic en **Apply**.

## Paso 4: Comandos útiles con Render CLI

```powershell
render services list          # Ver servicios creados
render logs -r gobernanza-api # Ver logs en vivo
render deploys create         # Disparar deploy manual
```

## Conexión desde el APK Android

Cuando `gobernanza-api` esté activo en Render, usa su URL HTTPS como `BASE_URL` en Retrofit:

```text
https://gobernanza-api.onrender.com/api/v1/
```
