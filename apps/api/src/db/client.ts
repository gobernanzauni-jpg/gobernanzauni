import postgres, { type Sql } from 'postgres';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { getEnv } from '../env.js';
import * as schema from './schema.js';

let sqlInstance: Sql | null = null;
let dbInstance: PostgresJsDatabase<typeof schema> | null = null;

type SupavisorPostgresOptions = NonNullable<Parameters<typeof postgres>[1]> & {
  max_pipeline?: number;
};

/**
 * Returns the shared postgres.js SQL client configured for Supavisor pooling.
 * Note: prepare: false + max_pipeline: 0 disables pipelining so Supavisor (:6543) never stalls concurrent queries.
 */
export function getSql(): Sql {
  if (sqlInstance) {
    return sqlInstance;
  }

  const env = getEnv();
  const poolMaxRaw = Number(process.env.DB_POOL_MAX ?? 5);
  const poolMax = Number.isInteger(poolMaxRaw) && poolMaxRaw >= 1 && poolMaxRaw <= 100 ? poolMaxRaw : 5;
  const options: SupavisorPostgresOptions = {
    prepare: false,
    fetch_types: false,
    max: poolMax,
    idle_timeout: 20,
    connect_timeout: 10,
  };
  sqlInstance = postgres(env.DATABASE_URL, options);

  return sqlInstance;
}

/**
 * Returns the Drizzle ORM instance bound to the shared postgres.js pool.
 */
export function getDb(): PostgresJsDatabase<typeof schema> {
  if (dbInstance) {
    return dbInstance;
  }
  dbInstance = drizzle(getSql(), { schema });
  return dbInstance;
}

/**
 * Safely converts postgres.js bigint/numeric string values to JS finite numbers.
 */
export function toNum(value: unknown, fallback = 0): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : fallback;
  }
  if (typeof value === 'bigint') {
    return Number(value);
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}
