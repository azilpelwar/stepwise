import path from 'node:path';
import { buildApp } from './app.js';
import { config } from './config.js';
import { migrate } from './db/migrate.js';
import { pool } from './db/pool.js';
import { loadContent } from './content/load.js';
import { seedContent } from './content/seed.js';

async function main(): Promise<void> {
  // D-010: migrate, then validate and seed content/, and only then listen, so /health answers only once seeded.
  await migrate(pool);
  const app = await buildApp();
  app.log.info('migrations applied');
  const bundle = await loadContent(path.resolve(config.CONTENT_DIR));
  const seeded = await seedContent(pool, bundle);
  app.log.info({ ...seeded, problems: bundle.problems.length }, `content ${seeded.status}`);

  let closing = false;
  const shutdown = async (signal: string) => {
    if (closing) return;
    closing = true;
    app.log.info({ signal }, 'shutting down');
    try {
      await app.close();
      await pool.end();
      process.exit(0);
    } catch (err) {
      app.log.error({ err }, 'shutdown failed');
      process.exit(1);
    }
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));

  await app.listen({ port: config.PORT, host: config.HOST });
}

main().catch((err: unknown) => {
  process.stderr.write(`Startup failed: ${err instanceof Error ? err.message : String(err)}\n`);
  void pool.end().catch(() => undefined);
  process.exit(1);
});
