/* Process entry point: config → database check → HTTP listener → graceful shutdown.
   SIGTERM is what ECS, Cloud Run and Kubernetes send before stopping a container:
   we stop accepting connections, let in-flight requests finish, then close the DB pool. */
// Load config first so a misconfiguration prints a clean checklist instead of a stack trace.
let config;
try { ({ default: config } = await import('./config/index.js')); }
catch (err) { console.error(err.code === 'CONFIG_INVALID' ? err.message : err); process.exit(1); }
const { default: logger } = await import('./lib/logger.js');
const { default: db, ping } = await import('./db/index.js');
const { createApp } = await import('./app.js');
const { startRealtime, stopRealtime } = await import('./realtime/index.js');
const { startPushOutbox, stopPushOutbox } = await import('./realtime/push-outbox.js');
const { startInProcessJobs, stopInProcessJobs } = await import('./jobs/index.js');

async function main() {
  try { await ping(); }
  catch (err) {
    logger.fatal({ err: { message: err.message, code: err.code } }, 'Cannot reach the database. Check DATABASE_URL / DB_SSL, and run `npm run setup` for a new database.');
    process.exit(1);
  }
  const [{ count }] = await db('knex_migrations').count({ count: '*' }).catch(() => [{ count: 0 }]);
  if (!count) {
    logger.warn('No migrations have run on this database. Run `npm run db:migrate` (and `npm run db:seed` for a first admin).');
  } else {
    await db.migrate.latest().catch(err => logger.warn({ err: err.message }, 'Auto-migration skipped'));
  }

  const app = createApp();
  const server = app.listen(config.PORT, config.HOST, () =>
    logger.info({ port: config.PORT, env: config.NODE_ENV, storage: config.STORAGE_DRIVER, sms: config.SMS_DRIVER, payments: config.PAYMENT_DRIVER }, `API listening on http://localhost:${config.PORT}`));
  server.keepAliveTimeout = 65000; // longer than AWS ALB (60 s) idle timeout, avoids 502s on reused connections
  server.headersTimeout = 66000;

  startRealtime();                       // LISTEN for database changes → SSE streams
  startInProcessJobs(logger);            // automatic photo verification within seconds
  startPushOutbox().catch(err => logger.error({ err }, 'push outbox failed to start'));

  let closing = false;
  const shutdown = signal => {
    if (closing) return;
    closing = true;
    logger.info({ signal }, 'Shutting down: draining connections');
    const force = setTimeout(() => { logger.error('Forced exit after 25 s'); process.exit(1); }, 25000);
    force.unref();
    stopPushOutbox();
    stopInProcessJobs();
    // SSE streams never finish on their own: end them so server.close() can complete.
    const realtimeClosed = stopRealtime();
    server.close(async () => {
      await realtimeClosed;
      await db.destroy().catch(() => {});
      logger.info('Shutdown complete');
      process.exit(0);
    });
    server.closeIdleConnections?.();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('unhandledRejection', err => logger.error({ err }, 'Unhandled promise rejection'));
}

main().catch(err => {
  // Config errors print a readable checklist; anything else is a crash.
  console.error(err.code === 'CONFIG_INVALID' ? err.message : err);
  process.exit(1);
});
