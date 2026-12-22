import http from 'k6/http';
import { check, sleep } from 'k6';

/**
 * 01_smoke_health.js
 * Prueba mínima segura (apta incluso para Render en producción con VUs bajos).
 * Uso:
 *   k6 run -e BASE_URL=http://localhost:8080 tests/load/01_smoke_health.js
 *   k6 run -e BASE_URL=https://gobernanza-api.onrender.com -e VUS=5 tests/load/01_smoke_health.js
 */
const BASE_URL = (__ENV.BASE_URL || 'http://localhost:8080').replace(/\/$/, '');
const VUS = Number(__ENV.VUS || 10);
const DURATION = __ENV.DURATION || '20s';

export const options = {
  vus: VUS,
  duration: DURATION,
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<800'],
  },
};

export default function () {
  const res = http.get(`${BASE_URL}/api/health`, { tags: { endpoint: 'health' } });
  check(res, {
    'health 200': (r) => r.status === 200,
    'status UP': (r) => r.body && r.body.includes('UP'),
  });
  sleep(1);
}
