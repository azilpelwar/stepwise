import { createHash } from 'node:crypto';
import type pg from 'pg';
import { withReadSnapshot } from '../../db/pool.js';
import { AppError, ErrorCode, notFound } from '../../lib/errors.js';
import * as repo from './repo.js';
import type { ProblemDetail } from './schema.js';

/** Business rules for the read-only catalogue: 503 before seeding, 404 for unknown slugs, ETag values. */

export const SLUG_PARAM = /^[a-z0-9-]{1,80}$/;
/** A public problem id (D-057): 1–9999, no leading zero, so each problem has exactly one id URL. */
export const ID_PARAM = /^[1-9][0-9]{0,3}$/;

const starting = () => new AppError(503, ErrorCode.starting, 'Content is still loading');
const problemNotFound = () => notFound('Problem not found');

/**
 * List ETag: sha256 of every problem's content hash (sorted by slug) plus the patterns hash (docs/API.md).
 * Each endpoint reads the ETag and the body in one REPEATABLE READ read-only transaction, so a re-seed running at the
 * same time can never pair an old ETag with a new body (or the reverse).
 */
async function listEtag(db: pg.PoolClient): Promise<string> {
  const state = await repo.getContentState(db);
  if (!state) throw starting();
  return createHash('sha256')
    .update([...state.problemHashes, state.patternsHash].join('\n'))
    .digest('hex');
}

export async function listPatterns() {
  return withReadSnapshot(async (db) => {
    const etag = await listEtag(db);
    return { etag, body: await repo.listPatterns(db) };
  });
}

export async function listProblems() {
  return withReadSnapshot(async (db) => {
    const etag = await listEtag(db);
    return { etag, body: await repo.listProblems(db) };
  });
}

/**
 * Returns the full problem (FR-55) by its public id (`/api/problems/4`, D-057) or its slug (old links), or throws 404
 * `Problem not found` (FR-57; malformed refs too, D-011). All-digit refs are ids: slugs always contain a letter.
 */
export async function getProblem(ref: string): Promise<{ etag: string; body: ProblemDetail }> {
  if (/^[0-9]+$/.test(ref)) {
    if (!ID_PARAM.test(ref)) throw problemNotFound();
    return withReadSnapshot((db) => readProblem(db, { id: Number(ref) }));
  }
  if (!SLUG_PARAM.test(ref)) throw problemNotFound();
  return withReadSnapshot((db) => readProblem(db, { slug: ref }));
}

async function readProblem(db: pg.PoolClient, ref: repo.ProblemRef): Promise<{ etag: string; body: ProblemDetail }> {
  const p = await repo.getProblem(ref, db);
  if (!p) {
    if (!(await repo.getContentState(db))) throw starting();
    throw problemNotFound();
  }
  // One client runs its queries one after another; sequential awaits keep that explicit.
  const examples = await repo.listExamples(p.id, db);
  const approaches = await repo.listApproaches(p.id, db);
  const inputOrder = p.io.inputs.map((i) => i.name);

  const body = {
    id: p.publicId,
    slug: p.slug,
    lcNumber: p.lcNumber,
    title: p.title,
    difficulty: p.difficulty,
    pattern: { slug: p.patternSlug, name: p.patternName },
    leetcodeUrl: p.leetcodeUrl,
    summary: p.summary,
    hint: p.hint,
    watchOut: p.watchOut,
    io: p.io,
    constraints: p.constraints,
    examples: examples.map((e) => ({
      ...e,
      // jsonb does not keep key order; present inputs in the io.inputs order.
      input: Object.fromEntries(inputOrder.filter((k) => k in e.input).map((k) => [k, e.input[k]])),
    })),
    approaches: approaches.map(({ snippets, ...a }) => ({
      ...a,
      snippets: Object.fromEntries(snippets.map((s) => [s.language, s.snippet])),
    })),
  } as ProblemDetail;
  return { etag: p.contentHash, body };
}
