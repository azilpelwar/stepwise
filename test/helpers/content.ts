import { cp, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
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

/**
 * A throwaway copy of content/ to mutate; call `cleanup()` when done. With `only`, the copy keeps just those
 * problems, so tests that assert exact rows and counts hold as more problems are published.
 */
export async function copyContent(only?: readonly string[]): Promise<{ dir: string; cleanup: () => Promise<void> }> {
  const dir = await mkdtemp(path.join(tmpdir(), 'stepwise-content-'));
  await cp(CONTENT_DIR, dir, { recursive: true });
  if (only) {
    for (const slug of await readdir(path.join(dir, 'problems'))) {
      if (!only.includes(slug)) await rm(path.join(dir, 'problems', slug), { recursive: true, force: true });
    }
  }
  return { dir, cleanup: () => rm(dir, { recursive: true, force: true }) };
}

/** The fixture the exact-shape API and seeder tests use: the real content/ with Two Sum as its only problem. */
export const FIXTURE_PROBLEMS = ['two-sum'] as const;

/** Loads the fixture content (real content/ reduced to FIXTURE_PROBLEMS). */
export async function loadFixtureContent(): Promise<ContentBundle> {
  const { dir, cleanup } = await copyContent(FIXTURE_PROBLEMS);
  try {
    return await loadContent(dir);
  } finally {
    await cleanup();
  }
}

/** Loads and seeds the fixture content into the test database. */
export async function seedFixtureContent(): Promise<{ bundle: ContentBundle; result: SeedResult }> {
  const bundle = await loadFixtureContent();
  return { bundle, result: await seedContent(pool, bundle) };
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
