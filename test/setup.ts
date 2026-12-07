import { afterAll } from 'vitest';
import { pool } from '../src/db/pool.js';

// Each test file gets its own module graph, so its own pool: close it when the file is done.
afterAll(async () => {
  await pool.end();
});
