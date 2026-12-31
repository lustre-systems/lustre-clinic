import { startBackupJob } from './background/backup.job.ts';
import { startMinAppJob } from './background/minApp.job.ts';
import { startTailnetRemovalJob } from './background/tailnetRemoval.job.ts';
import { config } from './config.ts';
import { runMigrations } from './db/migrate.ts';
import { logger } from './logger.ts';
import { healthService } from './modules/health/health.service.ts';
import { settingsService } from './modules/settings/settings.service.ts';
import { alert, startMonitoring, stopMonitoring } from './monitoring/index.ts';
import { createServer } from './server.ts';
import { disconnectAll } from './ws/index.ts';

startMonitoring({ isHealthy: async () => (await healthService.check()).ok });

if (config.MIGRATE_ON_BOOT) {
    try {
        await runMigrations();
        logger.info('migrations applied');
    } catch (err) {
        logger.fatal({ err }, 'migration failed');
        await alert({
            code: 'db.migration_failed',
            summary: 'Migrations failed on boot. The server did not start.',
            context: { error: err instanceof Error ? err.name : typeof err },
        });
        process.exit(1);
    }
} else {
    logger.info('migrations skipped on boot (MIGRATE_ON_BOOT=false)');
}

await settingsService.ensureSeeded();

const backupJob = startBackupJob();
const minAppJob = startMinAppJob();
const tailnetRemovalJob = startTailnetRemovalJob();

const server = createServer();

logger.info({ port: server.port }, 'lustre server listening');

// Under compose.yaml's stop_grace_period, so a stuck request ends here rather
// than in Docker's SIGKILL.
const DRAIN_TIMEOUT_MS = 20_000;
let stopping = false;

async function shutdown(signal: string) {
    if (stopping) return;
    stopping = true;
    logger.info({ signal }, 'shutting down');
    backupJob.stop();
    minAppJob.stop();
    tailnetRemovalJob.stop();
    stopMonitoring();
    // Phones hold their socket open indefinitely, and server.stop() waits on
    // them too, so they are told to go first. They reconnect once it is back.
    disconnectAll();
    const drained = await Promise.race([
        server.stop().then(() => true),
        Bun.sleep(DRAIN_TIMEOUT_MS).then(() => false),
    ]);
    if (!drained)
        logger.warn({ timeoutMs: DRAIN_TIMEOUT_MS }, 'requests still open at shutdown; exiting anyway');
    process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

export { config };
