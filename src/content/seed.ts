import type pg from 'pg';
import type { ContentBundle, LoadedProblem } from './load.js';

/** Advisory lock key for seeding; any constant shared by every instance (differs from the migration lock). */
export const SEED_LOCK_KEY = 728_391_005;

export type SeedResult =
  | { status: 'skipped'; contentHash: string }
  | { status: 'seeded'; contentHash: string; upserted: string[]; deleted: string[] };

async function writeProblem(client: pg.PoolClient, p: LoadedProblem): Promise<void> {
  const { rows } = await client.query<{ id: number }>(
    `INSERT INTO problems (slug, lc_number, title, difficulty, pattern_slug, sort_order, summary, hint, io, watch_out,
                           constraints, leetcode_url, content_hash, public_id, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, now())
     ON CONFLICT (slug) DO UPDATE SET
       public_id = EXCLUDED.public_id, lc_number = EXCLUDED.lc_number, title = EXCLUDED.title, difficulty = EXCLUDED.difficulty,
       pattern_slug = EXCLUDED.pattern_slug, sort_order = EXCLUDED.sort_order, summary = EXCLUDED.summary,
       hint = EXCLUDED.hint, io = EXCLUDED.io, watch_out = EXCLUDED.watch_out, constraints = EXCLUDED.constraints,
       leetcode_url = EXCLUDED.leetcode_url, content_hash = EXCLUDED.content_hash, updated_at = now()
     RETURNING id`,
    [
      p.slug,
      p.lcNumber,
      p.title,
      p.difficulty,
      p.pattern,
      p.sortOrder,
      p.summary,
      p.hint,
      JSON.stringify(p.io),
      p.watchOut,
      p.constraints,
      p.leetcodeUrl,
      p.contentHash,
      p.id,
    ],
  );
  const problemId = rows[0]!.id;

  // Children are rewritten whole: approaches cascade to snippets.
  await client.query('DELETE FROM approaches WHERE problem_id = $1', [problemId]);
  await client.query('DELETE FROM examples WHERE problem_id = $1', [problemId]);

  for (const a of p.approaches) {
    const ins = await client.query<{ id: number }>(
      `INSERT INTO approaches (problem_id, key, name, is_default, insight, time, space, time_why, space_why, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      [problemId, a.key, a.name, a.isDefault, a.insight, a.time, a.space, a.timeWhy, a.spaceWhy, a.sortOrder],
    );
    const approachId = ins.rows[0]!.id;
    for (const s of a.snippets) {
      await client.query(
        `INSERT INTO snippets (approach_id, language, lines, step_keys, source_hash) VALUES ($1, $2, $3, $4, $5)`,
        [
          approachId,
          s.language,
          JSON.stringify(s.snippet),
          [...new Set([...s.stepKeys, ...s.regionStepKeys])],
          s.sourceHash,
        ],
      );
    }
  }
  for (const e of p.examples) {
    await client.query(
      `INSERT INTO examples (problem_id, idx, label, input, expected, scenario) VALUES ($1, $2, $3, $4, $5, $6)`,
      [problemId, e.idx, e.label, JSON.stringify(e.input), JSON.stringify(e.expected), JSON.stringify(e.scenario)],
    );
  }
}

/**
 * Writes the bundle to the database in ONE transaction (CT-5):
 * - `pg_advisory_xact_lock` serializes concurrent seeders (several app instances starting together);
 * - if content_state already holds this content hash, nothing is written ("skipped");
 * - otherwise patterns are upserted, problems missing from content/ are deleted, changed problems are rewritten,
 *   unused patterns are deleted, and the per-problem invariants are re-checked before COMMIT.
 */
export async function seedContent(pool: pg.Pool, bundle: ContentBundle): Promise<SeedResult> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [SEED_LOCK_KEY]);

    const state = await client.query<{ content_hash: string }>('SELECT content_hash FROM content_state WHERE id = 1');
    if (state.rows[0]?.content_hash === bundle.contentHash) {
      await client.query('COMMIT');
      return { status: 'skipped', contentHash: bundle.contentHash };
    }

    for (const p of bundle.patterns) {
      await client.query(
        `INSERT INTO patterns (slug, name, description, sort_order) VALUES ($1, $2, $3, $4)
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description,
                                          sort_order = EXCLUDED.sort_order`,
        [p.slug, p.name, p.description, p.sortOrder],
      );
    }

    const slugs = bundle.problems.map((p) => p.slug);
    const deleted = await client.query<{ slug: string }>(
      'DELETE FROM problems WHERE NOT (slug = ANY($1::text[])) RETURNING slug',
      [slugs],
    );

    const existing = new Map(
      (await client.query<{ slug: string; content_hash: string }>('SELECT slug, content_hash FROM problems')).rows.map(
        (r) => [r.slug, r.content_hash],
      ),
    );
    const upserted: string[] = [];
    for (const p of bundle.problems) {
      if (existing.get(p.slug) === p.contentHash) continue;
      await writeProblem(client, p);
      upserted.push(p.slug);
    }

    await client.query('DELETE FROM patterns WHERE NOT (slug = ANY($1::text[]))', [bundle.patterns.map((p) => p.slug)]);

    // The validator already guarantees these; the database re-checks them inside the transaction (ARCHITECTURE.md).
    const broken = await client.query<{ slug: string }>(
      `SELECT p.slug FROM problems p
        WHERE (SELECT count(*) FROM approaches a WHERE a.problem_id = p.id AND a.is_default) <> 1
           OR (SELECT count(*) FROM approaches a WHERE a.problem_id = p.id) NOT BETWEEN 1 AND 3
           OR (SELECT count(*) FROM examples e WHERE e.problem_id = p.id) <> 3
           OR EXISTS (SELECT 1 FROM approaches a WHERE a.problem_id = p.id
                       AND (SELECT count(*) FROM snippets s WHERE s.approach_id = a.id) <> 3)`,
    );
    if (broken.rows.length > 0) {
      throw new Error(`Seed invariant violated for: ${broken.rows.map((r) => r.slug).join(', ')}`);
    }

    await client.query(
      `INSERT INTO content_state (id, content_hash, patterns_hash, seeded_at) VALUES (1, $1, $2, now())
       ON CONFLICT (id) DO UPDATE SET content_hash = EXCLUDED.content_hash, patterns_hash = EXCLUDED.patterns_hash,
                                      seeded_at = now()`,
      [bundle.contentHash, bundle.patternsHash],
    );
    await client.query('COMMIT');
    return {
      status: 'seeded',
      contentHash: bundle.contentHash,
      upserted,
      deleted: deleted.rows.map((r) => r.slug),
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
