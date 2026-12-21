import { getEnv } from '../../env.js';

/**
 * Render Cron Job entrypoint for daily DIRCE student roster synchronization.
 * Scheduled in render.yaml at "0 8 * * *" UTC (03:00 AM America/Lima).
 *
 * Next step: plug DirceProvider (ExcelRosterAdapter now, DirceApiAdapter once OTI authorizes DIRCE API)
 * with staging -> circuit breaker -> atomic upsert into core.student_condition & core.module_eligibility.
 */
async function runDirceDailySync(): Promise<void> {
  const startedAt = new Date().toISOString();
  const env = getEnv();

  console.log(`[dirce-sync] Starting daily sync check at ${startedAt} (tz=${env.APP_TIMEZONE})`);

  const mode = process.env.DIRCE_SYNC_MODE ?? 'DRY_RUN';
  if (mode === 'DRY_RUN') {
    console.log(
      '[dirce-sync] DIRCE_SYNC_MODE=DRY_RUN — scaffold ready. Configure DirceApiAdapter and set DIRCE_SYNC_MODE=LIVE when OTI credentials are approved.',
    );
    return;
  }

  throw new Error(
    `[dirce-sync] DIRCE_SYNC_MODE=${mode} is not implemented yet. Wire DirceProvider before enabling LIVE mode.`,
  );
}

runDirceDailySync()
  .then(() => {
    console.log('[dirce-sync] Completed successfully.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('[dirce-sync] Failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
