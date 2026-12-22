import fs from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';

/**
 * Generates `Proyecto/tests/load/codigos_prueba.json` (gitignored!) with N unique
 * regular eligible student codes (non-resident, without Pase Libre) for Grafana k6 tests.
 * Never prints personal data (names, emails, DNI, phone).
 *
 * Usage (from apps/api):
 *   npx tsx scripts/generate-k6-codes.ts 200
 */
const count = Math.max(1, Math.min(5000, Number(process.argv[2] ?? 200)));

const envFile = path.resolve(process.cwd(), '.env.local');
const envLine = fs.existsSync(envFile)
  ? fs.readFileSync(envFile, 'utf8').split(/\r?\n/).find((l) => l.startsWith('DATABASE_URL='))
  : undefined;
const dbUrl = process.env.DATABASE_URL || (envLine ? envLine.replace(/^DATABASE_URL=/, '').replace(/^['"]|['"]$/g, '') : '');

if (!dbUrl) {
  console.error('DATABASE_URL not found in environment or apps/api/.env.local');
  process.exit(1);
}

async function main() {
  const sql = postgres(dbUrl, { ssl: dbUrl.includes('render.com') ? 'require' : undefined, max: 1 });
  try {
    const [period] = await sql`SELECT id, code FROM core.academic_period WHERE active = TRUE LIMIT 1`;
    if (!period) {
      throw new Error('No active academic period found.');
    }

    const rows = await sql`
      SELECT DISTINCT UPPER(a.cod_alumno) AS cod
      FROM public.alumno a
      JOIN core.student_condition sc ON UPPER(sc.student_code) = UPPER(a.cod_alumno)
      WHERE sc.period_id = ${Number(period.id)}
        AND sc.academic_status = 'MATRICULADO'
        AND sc.is_resident = FALSE
        AND a.password_hash IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM public.pase_libre pl WHERE UPPER(pl.cod_alumno) = UPPER(a.cod_alumno)
        )
      ORDER BY cod ASC
      LIMIT ${count}
    `;

    const codes = rows.map((r) => String(r.cod));
    const outDir = path.resolve(process.cwd(), '../../tests/load');
    fs.mkdirSync(outDir, { recursive: true });
    const outFile = path.join(outDir, 'codigos_prueba.json');
    fs.writeFileSync(outFile, JSON.stringify(codes, null, 2), 'utf8');
    console.log(`Generated ${codes.length} unique regular codes for period ${period.code} -> ${outFile}`);
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
