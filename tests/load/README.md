# Pruebas de Estrés — Gobernanza UNI (Grafana k6)

> **Importante:** k6 prueba la **API backend** que consume el APK Android (no el archivo `.apk`). Para medir FPS/RAM/batería del APK en el celular usa **Android Studio Profiler**.

## Reglas de seguridad
1. **No dispares estrés alto contra Render Free (`https://gobernanza-api.onrender.com`).** Úsalo solo para `01_smoke_health.js` con VUs bajos (`5–10`).
2. Para `02_login_burst.js`, `03_comedor_hoy_polling.js` y `04_sala_espera_y_reserva.js` usa **API local (`http://localhost:8080`) o Staging con BD de prueba**.
3. `tests/load/codigos_prueba.json` y `tests/load/results/` están en `.gitignore` y **nunca deben subirse a Git**.
4. Cada usuario virtual (VU) usa un `codigoUni` distinto porque el sistema aplica **sesión única por estudiante** (`active_session_jti`).

## 1. Generar códigos únicos de prueba (sin PII)
Desde `Proyecto/apps/api`:
```powershell
npx.cmd tsx scripts/generate-k6-codes.ts 200
```
Esto crea `Proyecto/tests/load/codigos_prueba.json` con hasta `200` códigos regulares elegibles del periodo activo (sin residentes ni Pase Libre).

## 2. Ejecutar escenarios con k6

### A. Smoke test de salud (apto también para Render con VUs bajos)
```powershell
k6 run -e BASE_URL=https://gobernanza-api.onrender.com -e VUS=5 -e DURATION=20s tests/load/01_smoke_health.js
```

### B. Ráfaga de inicios de sesión (mide CPU de `bcrypt`)
```powershell
k6 run -e BASE_URL=http://localhost:8080 -e TARGET_VUS=50 tests/load/02_login_burst.js
```

### C. Polling de `Comedor Hoy` cada 10s
```powershell
k6 run -e BASE_URL=http://localhost:8080 -e TARGET_VUS=50 -e POLL_SEC=10 tests/load/03_comedor_hoy_polling.js
```

### D. Apertura de sala de espera (ventana de 50) + reserva opcional
Solo cola y disponibilidad (limpia saliendo automáticamente con `/salir`):
```powershell
k6 run -e BASE_URL=http://localhost:8080 -e PROG_ID=3703 -e TARGET_VUS=60 -e DO_RESERVE=false tests/load/04_sala_espera_y_reserva.js
```
Con reservas reales (`POST /reservar` + `Idempotency-Key`, **solo BD de prueba**):
```powershell
k6 run -e BASE_URL=http://localhost:8080 -e PROG_ID=3703 -e TARGET_VUS=60 -e DO_RESERVE=true tests/load/04_sala_espera_y_reserva.js
```

## 3. Variable `DB_POOL_MAX` en la API
El pool de PostgreSQL en `apps/api/src/db/client.ts` ahora lee `DB_POOL_MAX` (por defecto `5` para cuidar Render Free). En pruebas locales/staging contra un PostgreSQL con capacidad suficiente puedes arrancar la API con:
```powershell
$env:DB_POOL_MAX="20"; npm.cmd run dev
```

## 4. Cómo leer los resultados
- **`http_req_failed`**: debe ser `< 1%` (`< 0.01`). Si sube en picos, revisa pool de BD (`DB_POOL_MAX`) o timeouts.
- **`http_req_duration p(95)`**:
  - `/api/health` < `800 ms`
  - `/api/mobile/comedor/hoy` < `1200 ms`
  - `/api/mobile/auth/login` < `2500 ms` (limitado por `bcrypt`)
  - `/sala/:id/entrar` y `/sala/:id/estado` < `2000 ms` (serializado por `pg_advisory_xact_lock`)
- Si guardas resultados en JSON: añade `--summary-export tests/load/results/run_01.json`.

## 5. Limpieza después de pruebas
Revisa `tests/load/cleanup_test_run.sql` para limpiar entradas de cola y reservas de prueba.
