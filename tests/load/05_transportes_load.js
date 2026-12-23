import http from 'k6/http';
import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';

/**
 * 05_transportes_load.js
 * Prueba de carga para el módulo Transportes (La Burra):
 *  - GET /api/mobile/transportes/rutas (primera carga 200 + ETag -> revalidación 304)
 *  - GET /api/mobile/transportes/traslados (polling de posiciones GPS y ocupación)
 *  - GET /api/mobile/transportes/mi-codigo (generación de QR opaco HMAC UNI-B1.*)
 *  - GET /api/mobile/transportes/viajes y /avisos
 *
 * Uso (API local o staging):
 *   k6 run -e BASE_URL=http://localhost:8080 -e TARGET_VUS=30 tests/load/05_transportes_load.js
 */
const BASE_URL = (__ENV.BASE_URL || 'http://localhost:8080').replace(/\/$/, '');
const PILOT_PASS = __ENV.PILOT_PASS || '12345678';
const TARGET_VUS = Number(__ENV.TARGET_VUS || 25);
const POLL_SEC = Number(__ENV.POLL_SEC || 5);
const CODES_FILE = __ENV.CODES_FILE || './codigos_prueba.json';

const codes = new SharedArray('studentCodes', () => JSON.parse(open(CODES_FILE)));

let vuToken = null;
let cachedEtag = null;

export const options = {
  stages: [
    { duration: __ENV.RAMP_UP || '10s', target: TARGET_VUS },
    { duration: __ENV.HOLD || '30s', target: TARGET_VUS },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.02'],
    'http_req_duration{endpoint:rutas}': ['p(95)<1000'],
    'http_req_duration{endpoint:traslados}': ['p(95)<1000'],
    'http_req_duration{endpoint:mi_codigo}': ['p(95)<800'],
  },
};

export default function () {
  if (!vuToken) {
    const cod = codes[(__VU - 1) % codes.length];
    const loginRes = http.post(
      `${BASE_URL}/api/mobile/auth/login`,
      JSON.stringify({ codigoUni: cod, password: PILOT_PASS }),
      { headers: { 'Content-Type': 'application/json' }, tags: { endpoint: 'login' } },
    );
    if (!check(loginRes, { 'login 200': (r) => r.status === 200 })) {
      sleep(2);
      return;
    }
    vuToken = loginRes.json('token');
    cachedEtag = null;
  }

  const headers = { Authorization: `Bearer ${vuToken}` };
  if (cachedEtag) {
    headers['If-None-Match'] = cachedEtag;
  }

  // 1. Catálogo de rutas (espera 200 en 1ra llamada y 304 en subsecuentes)
  const rutasRes = http.get(`${BASE_URL}/api/mobile/transportes/rutas`, {
    headers,
    tags: { endpoint: 'rutas' },
  });
  check(rutasRes, {
    'rutas 200 o 304': (r) => r.status === 200 || r.status === 304,
  });
  if (rutasRes.status === 200) {
    const etag = rutasRes.headers['Etag'] || rutasRes.headers['ETag'];
    if (etag) cachedEtag = etag;
  } else if (rutasRes.status === 401) {
    vuToken = null;
    sleep(1);
    return;
  }

  const authOnly = { Authorization: `Bearer ${vuToken}` };

  // 2. Polling de traslados / GPS vivo
  const trRes = http.get(`${BASE_URL}/api/mobile/transportes/traslados`, {
    headers: authOnly,
    tags: { endpoint: 'traslados' },
  });
  check(trRes, { 'traslados 200': (r) => r.status === 200 });

  // 3. Generación de QR dinámico opaco
  const qrRes = http.get(`${BASE_URL}/api/mobile/transportes/mi-codigo`, {
    headers: authOnly,
    tags: { endpoint: 'mi_codigo' },
  });
  check(qrRes, {
    'mi-codigo 200': (r) => r.status === 200,
    'qr opaco UNI-B1': (r) => {
      try {
        return String(r.json('qrToken') || '').startsWith('UNI-B1.');
      } catch {
        return false;
      }
    },
  });

  // 4. Avisos y viajes (carga ligera complementaria)
  const avRes = http.get(`${BASE_URL}/api/mobile/transportes/avisos`, {
    headers: authOnly,
    tags: { endpoint: 'avisos' },
  });
  check(avRes, { 'avisos 200': (r) => r.status === 200 });

  sleep(POLL_SEC);
}
