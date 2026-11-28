const env = require('./config/env');
const { initDb, pool } = require('./db');

async function main() {
  await initDb();
  console.log('[startup] Database schema is ready.');

  if (env.role === 'worker') {
    const { runWorker } = require('./services/investigation-worker.service');
    await runWorker();
    await pool.end();
    return;
  }

  const app = require('./app');
  const server = app.listen(env.port, () => {
    console.log(`[api] Listening on port ${env.port}; source=${env.logSource}; region=${env.awsRegion}`);
  });

  const shutdown = () => server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch(error => {
  console.error('[startup] Failed:', error);
  process.exit(1);
});
