import http from 'k6/http';
import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';

/**
 * 02_login_burst.js
 * Evalúa saturación de CPU por bcrypt.compare en POST /api/mobile/auth/login.
 * Cada VU utiliza un codigoUni único para respetar la regla de sesión única.
 *
 * IMPORTANTE: ejecutar preferentemente en LOCAL / STAGING (BD de prueba).
 * Uso:
 *   k6 run -e BASE_URL=http://localhost:8080 -e TARGET_VUS=50 tests/load/02_login_burst.js
 */
const BASE_URL = (__ENV.BASE_URL || 'http://localhost:8080').replace(/\/$/, '');
const PILOT_PASS = __ENV.PILOT_PASS || '12345678';
const TARGET_VUS = Number(__ENV.TARGET_VUS || 20);
const CODES_FILE = __ENV.CODES_FILE || './codigos_prueba.json';

const codes = new SharedArray('studentCodes', () => JSON.parse(open(CODES_FILE)));

export const options = {
  stages: [
    { duration: __ENV.RAMP_UP || '10s', target: TARGET_VUS },
    { duration: __ENV.HOLD || '20s', target: TARGET_VUS },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.02'],
    'http_req_duration{endpoint:login}': ['p(95)<2500'],
  },
};

export default function () {
  const cod = codes[(__VU - 1) % codes.length];
  const res = http.post(
    `${BASE_URL}/api/mobile/auth/login`,
    JSON.stringify({ codigoUni: cod, password: PILOT_PASS }),
    {
      headers: { 'Content-Type': 'application/json' },
      tags: { endpoint: 'login' },
    }
  );
  check(res, {
    'login 200': (r) => r.status === 200,
    'has jwt token': (r) => {
      try {
        return Boolean(r.json('token'));
      } catch {
        return false;
      }
    },
  });
  sleep(Number(__ENV.SLEEP_SEC || 2));
}
