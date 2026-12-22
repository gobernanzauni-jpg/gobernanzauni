import http from 'k6/http';
import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';

/**
 * 03_comedor_hoy_polling.js
 * Simula N estudiantes con la pestaña Comedor abierta (refresco automático cada 10s).
 * Cada VU hace login 1 vez al inicio y luego consulta GET /api/mobile/comedor/hoy.
 *
 * Uso:
 *   k6 run -e BASE_URL=http://localhost:8080 -e TARGET_VUS=50 tests/load/03_comedor_hoy_polling.js
 */
const BASE_URL = (__ENV.BASE_URL || 'http://localhost:8080').replace(/\/$/, '');
const PILOT_PASS = __ENV.PILOT_PASS || '12345678';
const TARGET_VUS = Number(__ENV.TARGET_VUS || 20);
const POLL_SEC = Number(__ENV.POLL_SEC || 10);
const CODES_FILE = __ENV.CODES_FILE || './codigos_prueba.json';

const codes = new SharedArray('studentCodes', () => JSON.parse(open(CODES_FILE)));

let vuToken = null;

export const options = {
  stages: [
    { duration: __ENV.RAMP_UP || '15s', target: TARGET_VUS },
    { duration: __ENV.HOLD || '40s', target: TARGET_VUS },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.02'],
    'http_req_duration{endpoint:hoy}': ['p(95)<1200'],
  },
};

export default function () {
  if (!vuToken) {
    const cod = codes[(__VU - 1) % codes.length];
    const loginRes = http.post(
      `${BASE_URL}/api/mobile/auth/login`,
      JSON.stringify({ codigoUni: cod, password: PILOT_PASS }),
      { headers: { 'Content-Type': 'application/json' }, tags: { endpoint: 'login' } }
    );
    if (!check(loginRes, { 'login 200': (r) => r.status === 200 })) {
      sleep(2);
      return;
    }
    vuToken = loginRes.json('token');
  }

  const headers = { Authorization: `Bearer ${vuToken}` };
  const hoyRes = http.get(`${BASE_URL}/api/mobile/comedor/hoy`, {
    headers,
    tags: { endpoint: 'hoy' },
  });
  check(hoyRes, {
    'hoy 200': (r) => r.status === 200,
    'has servicios': (r) => {
      try {
        return Array.isArray(r.json('servicios'));
      } catch {
        return false;
      }
    },
  });

  if (hoyRes.status === 401) {
    vuToken = null; // Force re-login on next iteration if session was replaced
  }

  sleep(POLL_SEC);
}
