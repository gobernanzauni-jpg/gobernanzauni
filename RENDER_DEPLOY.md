# Despliegue de Gobernanza UNI en Render

Todo el proyecto en `PROYECTO/` corre **exclusivamente en Render** mediante el Blueprint [render.yaml](render.yaml).

## Servicios activos en Render

| Servicio | Tipo en Render | Carpeta | Función |
| --- | --- | --- | --- |
| `gobernanza-db` | PostgreSQL 17 | `database/` | BD única multi-servicio (`public`, `historico_scanneruni`, `core`, `audit`, `comedor`, `transportes`, `centro_medico`) |
| `gobernanza-api` | Web Service (Node 24) | `apps/api` | API Hono + Drizzle + SSE (`/api/health` como health check) |
| `erp-comedor` | Static Site (Vite SPA) | `apps/erp-comedor` | ERP administrativo de Comedor (rewrite `/* -> /index.html`) |
| `dirce-daily-sync` | GitHub Actions Cron | `.github/workflows/dirce-daily-sync.yml` | Sincronización diaria DIRCE (**03:00 AM America/Lima**, en modo `DRY_RUN`) |

## Comandos útiles con Render CLI

```powershell
render blueprints validate .\render.yaml
render services -o text
render deploys list srv-dckp2il6e07s73cvgjdg
render logs -r gobernanza-api --limit 100
render psql gobernanza-db
```

## Notas operativas (plan Free)

- `gobernanza-api` (plan Free) se suspende tras 15 min sin tráfico; el primer request tarda ~30–60 s en despertar.
- `gobernanza-db` (plan Free, 1 GB) **expira el `2027-01-20`** si no se migra a un plan de pago.
- Antes de salir a producción estudiantil (picos 06:20–06:30), pasar `gobernanza-api` y `gobernanza-db` a planes pagos sin reposo.

## Conexión desde el APK Android

```text
https://gobernanza-api.onrender.com/api/v1/
```
