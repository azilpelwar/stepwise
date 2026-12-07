import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { loadContent, type ContentBundle } from '../../src/content/load.js';
import { seedContent, type SeedResult } from '../../src/content/seed.js';
import { pool } from '../../src/db/pool.js';

/** The real content tree in the repo. */
export const CONTENT_DIR = path.resolve('content');

/** Loads and seeds the real content/ into the test database. */
export async function seedRealContent(): Promise<{ bundle: ContentBundle; result: SeedResult }> {
  const bundle = await loadContent(CONTENT_DIR);
  return { bundle, result: await seedContent(pool, bundle) };
}

/** A throwaway copy of content/ to mutate; call `cleanup()` when done. */
export async function copyContent(): Promise<{ dir: string; cleanup: () => Promise<void> }> {
  const dir = await mkdtemp(path.join(tmpdir(), 'stepwise-content-'));
  await cp(CONTENT_DIR, dir, { recursive: true });
  return { dir, cleanup: () => rm(dir, { recursive: true, force: true }) };
}

/** Loosely typed JSON for mutating fixtures in tests. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type LooseJson = Record<string, any>;

/** Reads a JSON file under `dir`, lets `fn` change it, and writes it back. */
export async function editJson(dir: string, rel: string, fn: (json: LooseJson) => void): Promise<void> {
  const file = path.join(dir, rel);
  const json = JSON.parse(await readFile(file, 'utf8')) as LooseJson;
  fn(json);
  await writeFile(file, JSON.stringify(json, null, 2));
}
