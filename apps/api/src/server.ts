import { serve } from '@hono/node-server';
import { getSql } from './db/client.js';
import { getEnv } from './env.js';
import app from './index.js';

const env = getEnv();

const server = serve(
  {
    fetch: app.fetch,
    port: env.PORT,
    hostname: '0.0.0.0',
  },
  (info) => {
    console.log(
      `[gobernanza-api] Running on http://0.0.0.0:${info.port} (env=${env.NODE_ENV}, tz=${env.APP_TIMEZONE})`,
    );
  },
);

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[gobernanza-api] Received ${signal}, shutting down gracefully...`);

  server.close(async () => {
    try {
      const sql = getSql();
      await sql.end({ timeout: 5 });
      console.log('[gobernanza-api] Database pool closed.');
      process.exit(0);
    } catch (err) {
      console.error('[gobernanza-api] Error closing database pool:', err);
      process.exit(1);
    }
  });

  // Safety exit if connections hang
  setTimeout(() => {
    console.error('[gobernanza-api] Forced shutdown after timeout.');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
