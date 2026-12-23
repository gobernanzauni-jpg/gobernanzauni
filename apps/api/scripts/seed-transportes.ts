import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import postgres from 'postgres';

/**
 * Idempotent seed for schema `transportes` directly from `burra_geo.js` (real OSM/OSRM routes & stops).
 * Also seeds fleet units U01..U05 (aforo_referencial = 80), daily trips for today (Lima),
 * and `core.role_grant` entries for existing ADMINISTRADOR users (`scope_area = 'TRANSPORTES'`).
 */

const envFile = path.resolve(process.cwd(), '.env.local');
const envLine = fs.existsSync(envFile)
  ? fs.readFileSync(envFile, 'utf8').split(/\r?\n/).find((l) => l.startsWith('DATABASE_URL='))
  : undefined;
const dbUrl =
  process.env.DATABASE_URL ||
  (envLine ? envLine.replace(/^DATABASE_URL=/, '').replace(/^['"]|['"]$/g, '') : '');

if (!dbUrl) {
  console.error('DATABASE_URL not found in environment or apps/api/.env.local');
  process.exit(1);
}

interface GeoVariant {
  km: number;
  total: number;
  paraderos: Array<[string, number, number, number]>;
  linea: Array<[number, number]>;
}

const ROUTE_META: Record<
  string,
  {
    name: string;
    zone: string;
    color: string;
    puntoUni: string;
    idaStart: string;
    retStart: string;
    idaPorConfirmar: boolean;
    retPorConfirmar: boolean;
    notaRet: string | null;
    unitCode: string;
    plate: string;
  }
> = {
  norte: {
    name: 'Ruta Norte',
    zone: 'Carabayllo – Comas',
    color: '#2456c9',
    puntoUni: 'Coliseo UNI',
    idaStart: '05:20',
    retStart: '20:00',
    idaPorConfirmar: false,
    retPorConfirmar: false,
    notaRet: null,
    unitCode: 'U01',
    plate: 'EGV-517',
  },
  'puente-piedra': {
    name: 'Puente Piedra',
    zone: 'Santa Rosa – Los Olivos',
    color: '#7a3db8',
    puntoUni: 'Topografía',
    idaStart: '05:10',
    retStart: '20:00',
    idaPorConfirmar: false,
    retPorConfirmar: false,
    notaRet: null,
    unitCode: 'U02',
    plate: 'EGS-824',
  },
  este: {
    name: 'Ruta Este',
    zone: 'San Juan de Lurigancho',
    color: '#0e8299',
    puntoUni: 'Coliseo UNI',
    idaStart: '05:20',
    retStart: '20:15',
    idaPorConfirmar: true,
    retPorConfirmar: true,
    notaRet: 'Salida 20:15 por obras viales (por confirmar)',
    unitCode: 'U03',
    plate: 'EAL-100',
  },
  sur: {
    name: 'Ruta Sur',
    zone: 'José Gálvez – Villa El Salvador',
    color: '#c25e00',
    puntoUni: 'Coliseo UNI',
    idaStart: '05:10',
    retStart: '20:00',
    idaPorConfirmar: true,
    retPorConfirmar: false,
    notaRet: null,
    unitCode: 'U04',
    plate: 'EAL-188',
  },
  huaycan: {
    name: 'Huaycán',
    zone: 'Ñaña – Ate',
    color: '#1d7d3e',
    puntoUni: 'Por confirmar',
    idaStart: '05:10',
    retStart: '20:00',
    idaPorConfirmar: true,
    retPorConfirmar: true,
    notaRet: 'Punto y hora por confirmar con Transportes',
    unitCode: 'U05',
    plate: 'EAK-756',
  },
};

function addMinutesToHhmm(hhmm: string, deltaMin: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  const total = Math.max(0, Math.round(h * 60 + m + deltaMin)) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}:00`;
}

function todayLima(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());
}

async function main() {
  const geoPath = path.resolve(
    process.cwd(),
    '../mobile-android/app/src/main/assets/burra_geo.js',
  );
  const geoSource = fs.readFileSync(geoPath, 'utf8');
  const sandbox: { window: { UNI_POS?: [number, number]; GEO?: Record<string, { ida: GeoVariant; ret: GeoVariant }> } } = {
    window: {},
  };
  vm.runInNewContext(geoSource, sandbox);
  const GEO = sandbox.window.GEO;
  if (!GEO) {
    throw new Error('Could not parse window.GEO from burra_geo.js');
  }

  const sql = postgres(dbUrl, {
    ssl: dbUrl.includes('render.com') ? 'require' : undefined,
    max: 1,
    prepare: false,
  });

  try {
    const migPath = path.resolve(
      process.cwd(),
      '../../database/migrations/20261223000001_transportes_v1.sql',
    );
    const migSql = fs.readFileSync(migPath, 'utf8');
    await sql.unsafe(migSql);
    console.log('Applied migration 20261223000001_transportes_v1.sql');

    const [period] = await sql`SELECT id, code FROM core.academic_period WHERE active = TRUE LIMIT 1`;
    const hoy = todayLima();
    let totalStops = 0;

    for (const [slug, meta] of Object.entries(ROUTE_META)) {
      const g = GEO[slug];
      if (!g) continue;

      // 1. Upsert route
      const [rutaRow] = await sql`
        INSERT INTO transportes.ruta (slug, name, zone, color_hex, version, active, updated_at)
        VALUES (${slug}, ${meta.name}, ${meta.zone}, ${meta.color}, 1, TRUE, NOW())
        ON CONFLICT (slug) DO UPDATE SET
          name = EXCLUDED.name,
          zone = EXCLUDED.zone,
          color_hex = EXCLUDED.color_hex,
          updated_at = NOW()
        RETURNING id
      `;
      const rutaId = Number(rutaRow.id);

      // 2. Upsert unit (aforo_referencial = 80 default, editable in ERP) & assignment
      const [unitRow] = await sql`
        INSERT INTO transportes.unidad (codigo, placa, aforo_referencial, status, active)
        VALUES (${meta.unitCode}, ${meta.plate}, 80, 'ACTIVO', TRUE)
        ON CONFLICT (codigo) DO UPDATE SET placa = EXCLUDED.placa, updated_at = NOW()
        RETURNING id
      `;
      const unitId = Number(unitRow.id);

      let [asigRow] = await sql`
        SELECT id FROM transportes.asignacion_unidad WHERE unidad_id = ${unitId} AND active = TRUE LIMIT 1
      `;
      if (!asigRow) {
        [asigRow] = await sql`
          INSERT INTO transportes.asignacion_unidad (unidad_id, active) VALUES (${unitId}, TRUE) RETURNING id
        `;
      }
      const asigId = Number(asigRow.id);

      // 3. Upsert both variants (IDA / RETORNO) and their ordered stops
      for (const dir of ['IDA', 'RETORNO'] as const) {
        const gv = dir === 'IDA' ? g.ida : g.ret;
        const startHhmm = dir === 'IDA' ? meta.idaStart : meta.retStart;
        const porConf = dir === 'IDA' ? meta.idaPorConfirmar : meta.retPorConfirmar;
        const nota = dir === 'RETORNO' ? meta.notaRet : null;

        const [rsRow] = await sql`
          INSERT INTO transportes.ruta_sentido (
            ruta_id, direction, punto_uni, hora_partida, horario_por_confirmar,
            nota_horario, polyline_json, distance_km, estimated_min, active, updated_at
          ) VALUES (
            ${rutaId}, ${dir}, ${meta.puntoUni}, ${(startHhmm + ':00')}::time, ${porConf},
            ${nota}, ${JSON.stringify(gv.linea)}::jsonb, ${gv.km}, ${Math.round(gv.total)}, TRUE, NOW()
          )
          ON CONFLICT (ruta_id, direction) DO UPDATE SET
            punto_uni = EXCLUDED.punto_uni,
            hora_partida = EXCLUDED.hora_partida,
            horario_por_confirmar = EXCLUDED.horario_por_confirmar,
            nota_horario = EXCLUDED.nota_horario,
            polyline_json = EXCLUDED.polyline_json,
            distance_km = EXCLUDED.distance_km,
            estimated_min = EXCLUDED.estimated_min,
            updated_at = NOW()
          RETURNING id
        `;
        const rsId = Number(rsRow.id);

        // Replace sequence only if not yet populated (preserve ERP edits on re-run!)
        const [existingSeq] = await sql`
          SELECT COUNT(*)::int AS cnt FROM transportes.ruta_paradero WHERE ruta_sentido_id = ${rsId}
        `;
        if (Number(existingSeq.cnt) === 0) {
          for (let i = 0; i < gv.paraderos.length; i++) {
            const [name, lat, lon, minFromStart] = gv.paraderos[i];
            let [stopRow] = await sql`
              SELECT id FROM transportes.paradero
              WHERE LOWER(name) = LOWER(${name})
                AND ABS(lat - ${lat}) < 0.005
                AND ABS(lon - ${lon}) < 0.005
              LIMIT 1
            `;
            if (!stopRow) {
              [stopRow] = await sql`
                INSERT INTO transportes.paradero (name, lat, lon, geofence_radius_m, active)
                VALUES (${name}, ${lat}, ${lon}, 60, TRUE)
                RETURNING id
              `;
              totalStops++;
            }
            const sched = addMinutesToHhmm(startHhmm, minFromStart);
            await sql`
              INSERT INTO transportes.ruta_paradero (ruta_sentido_id, paradero_id, seq_order, minutes_from_start, scheduled_time, active)
              VALUES (${rsId}, ${Number(stopRow.id)}, ${i + 1}, ${minFromStart}, ${sched}::time, TRUE)
              ON CONFLICT (ruta_sentido_id, seq_order) DO NOTHING
            `;
          }
        }

        // 4. Ensure today's daily trip exists
        const [existingTrip] = await sql`
          SELECT id FROM transportes.servicio_traslado
          WHERE fecha = ${hoy}::date AND ruta_sentido_id = ${rsId}
          LIMIT 1
        `;
        if (!existingTrip) {
          await sql`
            INSERT INTO transportes.servicio_traslado (fecha, period_id, ruta_sentido_id, asignacion_id, estado_traslado)
            VALUES (${hoy}::date, ${period ? Number(period.id) : null}, ${rsId}, ${asigId}, 'programado')
          `;
        }
      }
    }

    // 5. Grant TRANSPORTES admin role to existing ADMINISTRADOR users
    const admins = await sql`SELECT username FROM public.usuarios WHERE rol = 'ADMINISTRADOR'`;
    for (const a of admins) {
      const actorId = String(a.username);
      const [exists] = await sql`
        SELECT id FROM core.role_grant
        WHERE actor_id = ${actorId} AND scope_area = 'TRANSPORTES' AND status = 'ACTIVE'
        LIMIT 1
      `;
      if (!exists) {
        await sql`
          INSERT INTO core.role_grant (actor_id, role_code, scope_area, status)
          VALUES (${actorId}, 'ADMIN_TRANSPORTES', 'TRANSPORTES', 'ACTIVE')
        `;
      }
    }

    // 6. Seed one welcome notice if empty
    const [noticeCnt] = await sql`SELECT COUNT(*)::int AS cnt FROM transportes.aviso`;
    if (Number(noticeCnt.cnt) === 0) {
      await sql`
        INSERT INTO transportes.aviso (ruta_id, titulo, mensaje, severidad, activo, created_by)
        VALUES (
          NULL,
          'Piloto La Burra activo',
          'Los horarios de las rutas Este, Sur y Huaycán están marcados como por confirmar. Sube con tu QR o carné UNI.',
          'INFO',
          TRUE,
          'admin'
        )
      `;
    }

    const [rCnt] = await sql`SELECT COUNT(*)::int AS c FROM transportes.ruta`;
    const [rsCnt] = await sql`SELECT COUNT(*)::int AS c FROM transportes.ruta_sentido`;
    const [pCnt] = await sql`SELECT COUNT(*)::int AS c FROM transportes.paradero`;
    const [uCnt] = await sql`SELECT COUNT(*)::int AS c FROM transportes.unidad`;
    const [tCnt] = await sql`SELECT COUNT(*)::int AS c FROM transportes.servicio_traslado WHERE fecha = ${hoy}::date`;
    console.log(
      `SEED OK (${hoy}): rutas=${rCnt.c}, variantes=${rsCnt.c}, paraderos=${pCnt.c} (nuevos=${totalStops}), unidades=${uCnt.c}, traslados_hoy=${tCnt.c}`,
    );
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
