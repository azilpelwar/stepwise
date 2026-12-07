import pg from 'pg';
import { config } from '../config.js';

/** The one connection pool. Every query has a 5 s statement timeout. */
export const pool = new pg.Pool({
  connectionString: config.DATABASE_URL,
  max: config.DB_POOL_MAX,
  options: '-c statement_timeout=5000',
});

/** Runs `fn` inside BEGIN/COMMIT on one client; rolls back and rethrows on any error. */
export async function withTransaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Runs `fn` in one REPEATABLE READ, READ ONLY transaction: every query sees the same snapshot, so values read
 * together (an ETag and the body it describes) can never come from two different seeds.
 */
export async function withReadSnapshot<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
