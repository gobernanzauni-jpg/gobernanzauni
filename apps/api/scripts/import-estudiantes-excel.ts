import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import ExcelJS from 'exceljs';
import postgres from 'postgres';

// Load apps/api/.env.local if DATABASE_URL not already provided
const envPath = path.resolve(process.cwd(), '.env.local');
if (!process.env.DATABASE_URL && fs.existsSync(envPath)) {
  const envText = fs.readFileSync(envPath, 'utf8');
  for (const line of envText.split(/\r?\n/)) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (m && !process.env[m[1].trim()]) {
      process.env[m[1].trim()] = m[2].trim().replace(/^['"]|['"]$/g, '');
    }
  }
}

const DEFAULT_EXCEL_PATH = path.resolve(
  process.cwd(),
  '..',
  '..',
  'Estudiantes Matriculados por Facultad 2026-1 (1).xlsx',
);

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');

function cellStr(cell: ExcelJS.Cell): string {
  const v = cell.value;
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if ('richText' in v && Array.isArray(v.richText)) {
      return v.richText.map((t) => t.text).join('').trim();
    }
    if ('text' in v && v.text !== undefined) return String(v.text).trim();
    if ('result' in v && v.result !== undefined) return String(v.result).trim();
    return '';
  }
  return String(v).trim();
}

function titleCase(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/(^|[\s'-])([a-záéíóúüñ])/g, (_, p, c) => p + c.toUpperCase());
}

function deriveCiclo(codAlumno: string): number {
  const year = Number(codAlumno.slice(0, 4));
  if (!Number.isFinite(year) || year < 2018 || year > 2026) return 5;
  const approx = (2026 - year) * 2 + 1;
  return Math.max(1, Math.min(10, approx));
}

// Deterministic mulberry32 PRNG for reproducible resident/sample assignment
function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface ParsedStudent {
  codAlumno: string;
  nombre: string;
  apellido: string;
  idFacultad: number;
  idEspecialidad: number;
  sexo: 'Masculino' | 'Femenino' | null;
  dni: string | null;
  celular: string | null;
  correoUni: string | null;
  correoAlternativo: string | null;
  ciclo: number;
  creditos: number;
}

async function main() {
  const excelPath = process.argv[2] || DEFAULT_EXCEL_PATH;
  if (!fs.existsSync(excelPath)) {
    throw new Error(`Excel file not found: ${excelPath}`);
  }
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required');
  }

  const sql = postgres(process.env.DATABASE_URL, { prepare: false, max: 3, connect_timeout: 15 });

  try {
    const [period] = await sql`SELECT id, code FROM core.academic_period WHERE code = '2026-I' LIMIT 1`;
    if (!period) throw new Error('Period 2026-I not found. Run migration first.');
    const periodId = Number(period.id);

    const [sitRegular] = await sql`SELECT id FROM public.situacion_alumno WHERE LOWER(situacion) = 'regular' LIMIT 1`;
    const idSituacionRegular = Number(sitRegular?.id ?? 1);

    const facultades = await sql`SELECT id, abreviatura, nombre FROM public.facultad`;
    const facByAbbr = new Map<string, number>();
    for (const f of facultades) {
      facByAbbr.set(norm(String(f.abreviatura)), Number(f.id));
    }

    const especialidades = await sql`SELECT id, id_facultad, especialidad FROM public.especialidad`;
    const espByFacAndName = new Map<string, number>();
    for (const e of especialidades) {
      espByFacAndName.set(`${Number(e.id_facultad)}|${norm(String(e.especialidad))}`, Number(e.id));
    }

    // Track existing google_email ownership to avoid UNIQUE violation across legacy rows
    const existingEmails = await sql`SELECT cod_alumno, LOWER(google_email) AS email FROM public.alumno WHERE google_email IS NOT NULL`;
    const emailOwner = new Map<string, string>();
    for (const row of existingEmails) {
      emailOwner.set(String(row.email), String(row.cod_alumno).toUpperCase());
    }

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(excelPath);

    const students: ParsedStudent[] = [];
    const seenCodes = new Set<string>();
    const skippedEmails = { duplicateOrTaken: 0, empty: 0 };

    const rand = mulberry32(20260101);

    for (const ws of wb.worksheets) {
      const idFacultad = facByAbbr.get(norm(ws.name));
      if (!idFacultad) {
        console.warn(`Skipping unknown sheet: ${ws.name}`);
        continue;
      }

      for (let r = 9; r <= ws.rowCount; r++) {
        const row = ws.getRow(r);
        const codAlumno = cellStr(row.getCell(5)).toUpperCase();
        if (!codAlumno || seenCodes.has(codAlumno)) continue;
        seenCodes.add(codAlumno);

        const nombres = titleCase(cellStr(row.getCell(2)));
        const apPaterno = titleCase(cellStr(row.getCell(3)));
        const apMaterno = titleCase(cellStr(row.getCell(4)));
        const apellido = `${apPaterno} ${apMaterno}`.trim();
        const dni = cellStr(row.getCell(6)) || null;
        const espRaw = cellStr(row.getCell(8));
        const sexoRaw = cellStr(row.getCell(9)).toUpperCase();
        const correoUniRaw = cellStr(row.getCell(10)).toLowerCase();
        const correoAlt = cellStr(row.getCell(11)).toLowerCase() || null;
        const celular = cellStr(row.getCell(12)) || null;

        const idEspecialidad = espByFacAndName.get(`${idFacultad}|${norm(espRaw)}`);
        if (!idEspecialidad) {
          throw new Error(`Specialty not found in DB for ${ws.name}: "${espRaw}"`);
        }

        const sexo: 'Masculino' | 'Femenino' | null =
          sexoRaw === 'M' ? 'Masculino' : sexoRaw === 'F' ? 'Femenino' : null;

        let correoUni: string | null = null;
        if (!correoUniRaw) {
          skippedEmails.empty++;
        } else {
          const owner = emailOwner.get(correoUniRaw);
          if (!owner || owner === codAlumno) {
            correoUni = correoUniRaw;
            emailOwner.set(correoUniRaw, codAlumno);
          } else {
            skippedEmails.duplicateOrTaken++;
          }
        }

        const ciclo = deriveCiclo(codAlumno);
        const creditos = Math.min(220, Math.max(0, (ciclo - 1) * 20 + Math.floor(rand() * 10)));

        students.push({
          codAlumno,
          nombre: nombres,
          apellido,
          idFacultad,
          idEspecialidad,
          sexo,
          dni,
          celular,
          correoUni,
          correoAlternativo: correoAlt,
          ciclo,
          creditos,
        });
      }
    }

    const fileBuffer = fs.readFileSync(excelPath);
    const checksum = crypto.createHash('sha256').update(fileBuffer).digest('hex');

    const [batch] = await sql`
      INSERT INTO core.dirce_sync_batch (source, status, total_received, checksum, triggered_by)
      VALUES ('EXCEL', 'RUNNING', ${students.length}, ${checksum}, 'import-estudiantes-excel')
      RETURNING id
    `;
    const batchId = Number(batch.id);

    // Compute bcrypt hash of pilot password '12345678' once
    const pilotPasswordHash = await bcrypt.hash('12345678', 10);

    // Pick 200 deterministic residents from enrolled students
    const shuffled = [...students].sort(() => rand() - 0.5);
    const residentCodes = new Set(shuffled.slice(0, 200).map((s) => s.codAlumno));
    const paseLibreCodes = shuffled.slice(200, 230).map((s) => s.codAlumno);

    const BATCH_SIZE = 500;
    let applied = 0;

    for (let i = 0; i < students.length; i += BATCH_SIZE) {
      const chunk = students.slice(i, i + BATCH_SIZE);

      const alumnoValues = chunk.map((s) => ({
        cod_alumno: s.codAlumno,
        nombre: s.nombre.slice(0, 100),
        apellido: s.apellido.slice(0, 100),
        id_facultad: s.idFacultad,
        id_situacion: idSituacionRegular,
        id_especialidad: s.idEspecialidad,
        creditos: s.creditos,
        sexo: s.sexo,
        google_email: s.correoUni ? s.correoUni.slice(0, 100) : null,
        dni: s.dni ? s.dni.slice(0, 15) : null,
        celular: s.celular ? s.celular.slice(0, 20) : null,
        correo_alternativo: s.correoAlternativo ? s.correoAlternativo.slice(0, 150) : null,
        password_hash: pilotPasswordHash,
        must_change_password: true,
        ciclo: s.ciclo,
      }));

      await sql`
        INSERT INTO public.alumno ${sql(
          alumnoValues,
          'cod_alumno',
          'nombre',
          'apellido',
          'id_facultad',
          'id_situacion',
          'id_especialidad',
          'creditos',
          'sexo',
          'google_email',
          'dni',
          'celular',
          'correo_alternativo',
          'password_hash',
          'must_change_password',
          'ciclo',
        )}
        ON CONFLICT (cod_alumno) DO UPDATE SET
          nombre = EXCLUDED.nombre,
          apellido = EXCLUDED.apellido,
          id_facultad = EXCLUDED.id_facultad,
          id_situacion = EXCLUDED.id_situacion,
          id_especialidad = EXCLUDED.id_especialidad,
          creditos = COALESCE(EXCLUDED.creditos, public.alumno.creditos),
          sexo = COALESCE(EXCLUDED.sexo, public.alumno.sexo),
          google_email = COALESCE(EXCLUDED.google_email, public.alumno.google_email),
          dni = EXCLUDED.dni,
          celular = EXCLUDED.celular,
          correo_alternativo = EXCLUDED.correo_alternativo,
          password_hash = COALESCE(public.alumno.password_hash, EXCLUDED.password_hash),
          ciclo = EXCLUDED.ciclo,
          updated_at = NOW()
      `;

      const condValues = chunk.map((s) => ({
        student_code: s.codAlumno,
        period_id: periodId,
        academic_status: 'MATRICULADO',
        is_resident: residentCodes.has(s.codAlumno),
        is_scholarship: false,
        credits: s.creditos,
        raw_flags: JSON.stringify({ source: 'EXCEL_2026_I' }),
        sync_batch_id: batchId,
      }));

      await sql`
        INSERT INTO core.student_condition ${sql(
          condValues,
          'student_code',
          'period_id',
          'academic_status',
          'is_resident',
          'is_scholarship',
          'credits',
          'raw_flags',
          'sync_batch_id',
        )}
        ON CONFLICT (student_code, period_id) DO UPDATE SET
          academic_status = EXCLUDED.academic_status,
          is_resident = EXCLUDED.is_resident,
          credits = EXCLUDED.credits,
          sync_batch_id = EXCLUDED.sync_batch_id,
          updated_at = NOW()
      `;

      const eligValues = chunk.map((s) => ({
        student_code: s.codAlumno,
        period_id: periodId,
        module_code: 'COMEDOR',
        status: 'ELIGIBLE',
        reason: residentCodes.has(s.codAlumno)
          ? 'Residente matriculado 2026-I (PUNTO RESIDENCIA)'
          : 'Estudiante matriculado 2026-I',
        source: 'DIRCE_RULE',
      }));

      await sql`
        INSERT INTO core.module_eligibility ${sql(
          eligValues,
          'student_code',
          'period_id',
          'module_code',
          'status',
          'reason',
          'source',
        )}
        ON CONFLICT (student_code, period_id, module_code) DO UPDATE SET
          status = EXCLUDED.status,
          reason = EXCLUDED.reason,
          updated_at = NOW()
      `;

      applied += chunk.length;
    }

    // Ensure 5 non-enrolled legacy students have NO_MATRICULADO / BLOCKED in 2026-I for testing
    const nonEnrolled = await sql`
      SELECT cod_alumno FROM public.alumno a
      WHERE NOT EXISTS (
        SELECT 1 FROM core.student_condition sc
        WHERE sc.student_code = a.cod_alumno AND sc.period_id = ${periodId}
      )
      ORDER BY a.id DESC
      LIMIT 5
    `;
    for (const row of nonEnrolled) {
      const code = String(row.cod_alumno).toUpperCase();
      await sql`
        UPDATE public.alumno SET password_hash = COALESCE(password_hash, ${pilotPasswordHash}) WHERE cod_alumno = ${code}
      `;
      await sql`
        INSERT INTO core.student_condition (student_code, period_id, academic_status, is_resident, is_scholarship, sync_batch_id)
        VALUES (${code}, ${periodId}, 'NO_MATRICULADO', FALSE, FALSE, ${batchId})
        ON CONFLICT (student_code, period_id) DO NOTHING
      `;
      await sql`
        INSERT INTO core.module_eligibility (student_code, period_id, module_code, status, reason, source)
        VALUES (${code}, ${periodId}, 'COMEDOR', 'BLOCKED', 'Sin matrícula vigente en 2026-I', 'DIRCE_RULE')
        ON CONFLICT (student_code, period_id, module_code) DO NOTHING
      `;
    }

    // Seed 30 global Pase Libre test records (id_area = NULL -> any area)
    const [almuerzo] = await sql`SELECT id FROM public.tipo_servicio WHERE LOWER(nombre) = 'almuerzo' LIMIT 1`;
    const [cena] = await sql`SELECT id FROM public.tipo_servicio WHERE LOWER(nombre) = 'cena' LIMIT 1`;
    const almId = Number(almuerzo?.id ?? 2);
    const cenaId = Number(cena?.id ?? 3);

    for (const code of paseLibreCodes) {
      const [exists] = await sql`
        SELECT id FROM public.pase_libre WHERE cod_alumno = ${code} AND id_tipo_servicio = ${almId} LIMIT 1
      `;
      if (!exists) {
        await sql`
          INSERT INTO public.pase_libre (cod_alumno, motivo, fecha_pase_libre, dias_semana, id_area, id_tipo_servicio)
          VALUES (${code}, 'Prueba piloto Pase Libre global', NOW(), 'LUN,MAR,MIE,JUE,VIE', NULL, ${almId})
        `;
      }
      const [existsC] = await sql`
        SELECT id FROM public.pase_libre WHERE cod_alumno = ${code} AND id_tipo_servicio = ${cenaId} LIMIT 1
      `;
      if (!existsC) {
        await sql`
          INSERT INTO public.pase_libre (cod_alumno, motivo, fecha_pase_libre, dias_semana, id_area, id_tipo_servicio)
          VALUES (${code}, 'Prueba piloto Pase Libre global', NOW(), 'LUN,MAR,MIE,JUE,VIE', NULL, ${cenaId})
        `;
      }
    }

    // Ensure demo programming exists for today and the next 4 days (without touching historical rows)
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());
    const baseDate = new Date(`${today}T00:00:00Z`);
    const sampleMenus = [
      {
        servicio: 1,
        nombrePlato: 'Quinua con manzana, Pan con tortilla de verduras, Plátano',
        energia: 575,
        proteinas: 15,
        lipidos: 10,
        carbohidratos: 105,
        racionesP: 0,
        racionesV: 400,
        items: [
          { tipo: 'Bebida', nombre: 'Quinua con manzana', porcion: '1 vaso · 250 ml', kcal: 180, alergenos: '' },
          { tipo: 'Pan', nombre: 'Pan con tortilla de verduras', porcion: '1 unidad', kcal: 290, alergenos: 'Gluten, huevo' },
          { tipo: 'Fruta', nombre: 'Plátano', porcion: '1 unidad', kcal: 105, alergenos: '' },
        ],
      },
      {
        servicio: almId,
        nombrePlato: 'Sopa de quinua, Ají de gallina con arroz, Chicha morada, Mazamorra morada',
        energia: 1120,
        proteinas: 45,
        lipidos: 34,
        carbohidratos: 160,
        racionesP: 0,
        racionesV: 2000,
        items: [
          { tipo: 'Entrada', nombre: 'Sopa de quinua', porcion: '1 plato · 300 ml', kcal: 210, alergenos: 'Apio' },
          { tipo: 'Segundo', nombre: 'Ají de gallina con arroz', porcion: '1 plato', kcal: 620, alergenos: 'Lácteos, gluten, frutos secos' },
          { tipo: 'Refresco', nombre: 'Chicha morada', porcion: '1 vaso · 250 ml', kcal: 120, alergenos: '' },
          { tipo: 'Postre', nombre: 'Mazamorra morada', porcion: '1 taza', kcal: 170, alergenos: '' },
        ],
      },
      {
        servicio: cenaId,
        nombrePlato: 'Crema de zapallo, Estofado de pollo con arroz, Infusión de manzanilla',
        energia: 735,
        proteinas: 35,
        lipidos: 22,
        carbohidratos: 100,
        racionesP: 0,
        racionesV: 600,
        items: [
          { tipo: 'Entrada', nombre: 'Crema de zapallo', porcion: '1 plato · 250 ml', kcal: 160, alergenos: 'Lácteos' },
          { tipo: 'Segundo', nombre: 'Estofado de pollo con arroz', porcion: '1 plato', kcal: 540, alergenos: '' },
          { tipo: 'Bebida', nombre: 'Infusión de manzanilla', porcion: '1 taza · con azúcar', kcal: 35, alergenos: '' },
        ],
      },
    ];

    const regularAreas = await sql`
      SELECT id FROM public.area_recepcion
      WHERE activo = TRUE AND UPPER(area) NOT IN ('LIBRE', 'PUNTO RESIDENCIA')
      ORDER BY id ASC
    `;

    for (let d = 0; d < 5; d++) {
      const dt = new Date(baseDate.getTime() + d * 86_400_000);
      const fechaStr = dt.toISOString().slice(0, 10);

      await sql`
        INSERT INTO comedor.service_day_status (fecha, period_id, estado, nota)
        VALUES (${fechaStr}::date, ${periodId}, 'NORMAL', NULL)
        ON CONFLICT (fecha) DO NOTHING
      `;

      for (const sm of sampleMenus) {
        const [existingProg] = await sql`
          SELECT id FROM public.programacion_servicio
          WHERE fecha_programacion = ${fechaStr}::date AND id_tipo_servicio = ${sm.servicio}
          LIMIT 1
        `;
        if (existingProg) continue;

        const [menu] = await sql`
          INSERT INTO public.menu_diario (nombre_plato, energia, proteinas, lipidos, carbohidratos)
          VALUES (${sm.nombrePlato}, ${sm.energia}, ${sm.proteinas}, ${sm.lipidos}, ${sm.carbohidratos})
          RETURNING id
        `;
        const menuId = Number(menu.id);
        for (let i = 0; i < sm.items.length; i++) {
          const it = sm.items[i];
          await sql`
            INSERT INTO comedor.menu_item (id_menu, tipo, nombre, porcion, kcal, alergenos, orden)
            VALUES (${menuId}, ${it.tipo}, ${it.nombre}, ${it.porcion}, ${it.kcal}, ${it.alergenos}, ${i + 1})
          `;
        }

        const plSlots = sm.servicio === 1 ? 0 : paseLibreCodes.length;
        const [prog] = await sql`
          INSERT INTO public.programacion_servicio (
            raciones_presencial, raciones_prog_libre, raciones_dispon_libre, raciones_virtual,
            fecha_programacion, fecha_creacion, id_tipo_servicio, id_menu, period_id, raciones_turno_libre, turno_libre_activo
          ) VALUES (
            ${sm.racionesP}, ${plSlots}, ${plSlots}, ${sm.racionesV},
            ${fechaStr}::date, NOW(), ${sm.servicio}, ${menuId}, ${periodId}, 0, FALSE
          )
          RETURNING id
        `;
        const progId = Number(prog.id);

        const turnosBase = await sql`
          SELECT numero, hora_inicio::text, hora_fin::text FROM public.turno
          WHERE id_tipo_servicio = ${sm.servicio}
          ORDER BY numero ASC
        `;
        const tCount = Math.max(1, turnosBase.length);
        const aCount = Math.max(1, regularAreas.length);
        const perSlot = Math.floor(sm.racionesV / (tCount * aCount));
        let remainder = sm.racionesV - perSlot * tCount * aCount;

        for (const area of regularAreas) {
          await sql`
            INSERT INTO public.programacion_area (id_programacion, id_area)
            VALUES (${progId}, ${Number(area.id)})
            ON CONFLICT DO NOTHING
          `;
        }

        for (const tb of turnosBase) {
          const [tp] = await sql`
            INSERT INTO public.turno_programado (numero, hora_inicio, hora_fin, id_programacion)
            VALUES (${Number(tb.numero)}, ${String(tb.hora_inicio)}, ${String(tb.hora_fin)}, ${progId})
            RETURNING id
          `;
          for (const area of regularAreas) {
            const extra = remainder > 0 ? 1 : 0;
            if (remainder > 0) remainder--;
            const qty = perSlot + extra;
            await sql`
              INSERT INTO public.racion (
                cant_programado, cant_registro_presencial, cant_registro_virtual, cant_recepcion, cant_pase_libre,
                id_area, id_programacion, id_turno_programado
              ) VALUES (${qty}, 0, ${qty}, 0, 0, ${Number(area.id)}, ${progId}, ${Number(tp.id)})
            `;
          }
        }
      }
    }

    await sql`
      UPDATE core.dirce_sync_batch
      SET status = 'APPLIED',
          total_applied = ${applied},
          finished_at = NOW(),
          summary = ${JSON.stringify({
            period: '2026-I',
            residentsAssigned: residentCodes.size,
            paseLibreAssigned: paseLibreCodes.length,
            nonEnrolledSeeded: nonEnrolled.length,
            skippedEmails,
          })}::jsonb
      WHERE id = ${batchId}
    `;

    console.log('=== IMPORT COMPLETE (NO PII LOGGED) ===');
    console.log(`Period: 2026-I (id=${periodId})`);
    console.log(`Students upserted: ${applied}`);
    console.log(`Skipped emails: empty=${skippedEmails.empty}, taken=${skippedEmails.duplicateOrTaken}`);
    console.log(`Residents assigned (random seed): ${residentCodes.size}`);
    console.log(`Pase Libre assigned (global, any area): ${paseLibreCodes.length}`);
    console.log(`Sample regular student code: ${shuffled[230].codAlumno} (password: 12345678)`);
    console.log(`Sample resident student code: ${[...residentCodes][0]} (password: 12345678)`);
    console.log(`Sample pase libre student code: ${paseLibreCodes[0]} (password: 12345678)`);
    if (nonEnrolled[0]) {
      console.log(`Sample NO_MATRICULADO code: ${String(nonEnrolled[0].cod_alumno).toUpperCase()} (password: 12345678)`);
    }
    console.log(`Demo programming seeded starting from: ${today} (5 days)`);
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
