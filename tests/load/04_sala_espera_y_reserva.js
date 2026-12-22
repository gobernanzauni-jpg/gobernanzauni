import http from 'k6/http';
import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';
import { Counter } from 'k6/metrics';

/**
 * 04_sala_espera_y_reserva.js
 * Escenario crítico realista de apertura de almuerzo:
 *   1. Login (1 vez por VU, código único)
 *   2. GET /api/mobile/comedor/hoy
 *   3. POST /api/mobile/comedor/sala/:idProgramacion/entrar (ventana deslizante de 50)
 *   4. Polling GET /api/mobile/comedor/sala/:idProgramacion/estado cada 3.5s
 *   5. Al recibir status=ADMITTED -> GET /disponibilidad/:idProgramacion
 *   6. (Opcional) Si DO_RESERVE=true -> POST /reservar con Idempotency-Key
 *
 * IMPORTANTE: Con DO_RESERVE=true o alto TARGET_VUS, usar SIEMPRE una BD de prueba/staging!
 * Uso:
 *   k6 run -e BASE_URL=http://localhost:8080 -e PROG_ID=3703 -e TARGET_VUS=60 tests/load/04_sala_espera_y_reserva.js
 *   k6 run -e BASE_URL=http://localhost:8080 -e PROG_ID=3703 -e TARGET_VUS=80 -e DO_RESERVE=true tests/load/04_sala_espera_y_reserva.js
 */
const BASE_URL = (__ENV.BASE_URL || 'http://localhost:8080').replace(/\/$/, '');
const PROG_ID = String(__ENV.PROG_ID || '3703');
const PILOT_PASS = __ENV.PILOT_PASS || '12345678';
const TARGET_VUS = Number(__ENV.TARGET_VUS || 60);
const DO_RESERVE = String(__ENV.DO_RESERVE || 'false').toLowerCase() === 'true';
const MAX_POLLS = Number(__ENV.MAX_POLLS || 5);
const CODES_FILE = __ENV.CODES_FILE || './codigos_prueba.json';

const codes = new SharedArray('studentCodes', () => JSON.parse(open(CODES_FILE)));

const admittedCount = new Counter('sala_admitted_total');
const reservedCount = new Counter('tickets_reserved_total');
const soldOutCount = new Counter('slot_sold_out_total');
const windowClosedCount = new Counter('window_closed_total');

export const options = {
  scenarios: {
    apertura_comedor: {
      executor: 'per-vu-iterations',
      vus: TARGET_VUS,
      iterations: 1,
      maxDuration: __ENV.MAX_DURATION || '3m',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.05'],
    'http_req_duration{endpoint:sala_entrar}': ['p(95)<2500'],
    'http_req_duration{endpoint:sala_estado}': ['p(95)<2000'],
  },
};

export default function () {
  if (codes.length < TARGET_VUS) {
    throw new Error(`Se necesitan al menos ${TARGET_VUS} códigos únicos en ${CODES_FILE} (hay ${codes.length}).`);
  }
  const cod = codes[__VU - 1];

  // 1. Login único
  const loginRes = http.post(
    `${BASE_URL}/api/mobile/auth/login`,
    JSON.stringify({ codigoUni: cod, password: PILOT_PASS }),
    { headers: { 'Content-Type': 'application/json' }, tags: { endpoint: 'login' } }
  );
  if (!check(loginRes, { 'login 200': (r) => r.status === 200 })) return;
  const token = loginRes.json('token');
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  // 2. Comedor hoy
  const hoyRes = http.get(`${BASE_URL}/api/mobile/comedor/hoy`, { headers, tags: { endpoint: 'hoy' } });
  check(hoyRes, { 'hoy 200': (r) => r.status === 200 });

  // 3. Entrar a sala de espera (ventana de 50)
  const enterRes = http.post(
    `${BASE_URL}/api/mobile/comedor/sala/${PROG_ID}/entrar`,
    null,
    { headers, tags: { endpoint: 'sala_entrar' } }
  );
  if (enterRes.status === 400) {
    windowClosedCount.add(1);
    return;
  }
  if (!check(enterRes, { 'sala_entrar 200/409': (r) => r.status === 200 || r.status === 409 })) return;
  if (enterRes.status !== 200) return;

  let status = enterRes.json('status');
  let leaseToken = enterRes.json('leaseToken');

  // 4. Polling cada 3.5s hasta ser ADMITTED o llegar a MAX_POLLS
  for (let i = 0; i < MAX_POLLS && status === 'WAITING'; i++) {
    sleep(3.5);
    const stRes = http.get(
      `${BASE_URL}/api/mobile/comedor/sala/${PROG_ID}/estado`,
      { headers, tags: { endpoint: 'sala_estado' } }
    );
    if (!check(stRes, { 'sala_estado 200': (r) => r.status === 200 })) break;
    status = stRes.json('status');
    leaseToken = stRes.json('leaseToken');
  }

  if (status !== 'ADMITTED' || !leaseToken) {
    // Salir limpiamente si solo se probó la cola sin reservar
    if (!DO_RESERVE) {
      http.post(`${BASE_URL}/api/mobile/comedor/sala/${PROG_ID}/salir`, null, { headers, tags: { endpoint: 'sala_salir' } });
    }
    return;
  }
  admittedCount.add(1);

  // 5. Consultar disponibilidad real por área y turno
  const dispRes = http.get(
    `${BASE_URL}/api/mobile/comedor/disponibilidad/${PROG_ID}`,
    { headers, tags: { endpoint: 'disponibilidad' } }
  );
  if (!check(dispRes, { 'disponibilidad 200': (r) => r.status === 200 })) return;

  if (!DO_RESERVE) {
    http.post(`${BASE_URL}/api/mobile/comedor/sala/${PROG_ID}/salir`, null, { headers, tags: { endpoint: 'sala_salir' } });
    return;
  }

  // 6. Elegir primer turno con stock > 0 y reservar con Idempotency-Key
  const areas = dispRes.json('areas') || [];
  let chosen = null;
  for (const area of areas) {
    for (const t of (area.turnos || [])) {
      if (t.available > 0) {
        chosen = { idArea: area.idArea, idTurnoProgramado: t.idTurnoProgramado };
        break;
      }
    }
    if (chosen) break;
  }
  if (!chosen) {
    soldOutCount.add(1);
    return;
  }

  const idemKey = `k6-${PROG_ID}-${cod}-${Date.now()}`;
  const reserveRes = http.post(
    `${BASE_URL}/api/mobile/comedor/reservar`,
    JSON.stringify({
      idProgramacion: Number(PROG_ID),
      idArea: chosen.idArea,
      idTurnoProgramado: chosen.idTurnoProgramado,
      leaseToken,
    }),
    {
      headers: Object.assign({}, headers, { 'Idempotency-Key': idemKey }),
      tags: { endpoint: 'reservar' },
    }
  );
  if (reserveRes.status === 201) {
    reservedCount.add(1);
  } else if (reserveRes.status === 409) {
    soldOutCount.add(1);
  }
  check(reserveRes, { 'reservar 201/409': (r) => r.status === 201 || r.status === 409 });
}
