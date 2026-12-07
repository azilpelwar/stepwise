import pg from 'pg';
import { migrate } from '../src/db/migrate.js';
import { testDatabaseUrl } from './helpers/test-db-url.js';

/** Runs once before the suite: applies every migration to the test database (start it with `make db`). */
export default async function setup(): Promise<void> {
  const pool = new pg.Pool({ connectionString: testDatabaseUrl, max: 1 });
  try {
    await migrate(pool);
  } catch (err) {
    throw new Error(
      `Could not migrate ${testDatabaseUrl.replace(/:[^:@/]+@/, ':***@')}. Is Postgres up? Run \`make db\`.\n${String(err)}`,
      { cause: err },
    );
  } finally {
    await pool.end();
  }
}
