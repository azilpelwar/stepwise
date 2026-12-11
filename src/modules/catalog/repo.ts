import type pg from 'pg';
import { pool } from '../../db/pool.js';

/** SQL only. Rows come back already in API field names; the service assembles and orders them. */

type Db = Pick<pg.Pool, 'query'>;

export interface ContentStateRow {
  contentHash: string;
  patternsHash: string;
  problemHashes: string[];
}

/** The seed state plus every problem's hash (sorted by slug), or null when the database was never seeded. */
export async function getContentState(db: Db = pool): Promise<ContentStateRow | null> {
  const { rows } = await db.query<ContentStateRow>(
    `SELECT cs.content_hash AS "contentHash", cs.patterns_hash AS "patternsHash",
            COALESCE((SELECT array_agg(p.content_hash ORDER BY p.slug) FROM problems p), '{}') AS "problemHashes"
       FROM content_state cs WHERE cs.id = 1`,
  );
  return rows[0] ?? null;
}

export interface PatternRow {
  slug: string;
  name: string;
  description: string;
  sortOrder: number;
  problemCount: number;
}

/** Patterns that have at least one problem, by sortOrder (FR-53). */
export async function listPatterns(db: Db = pool): Promise<PatternRow[]> {
  const { rows } = await db.query<PatternRow>(
    `SELECT pa.slug, pa.name, pa.description, pa.sort_order AS "sortOrder", count(pr.id)::int AS "problemCount"
       FROM patterns pa
       JOIN problems pr ON pr.pattern_slug = pa.slug
      GROUP BY pa.slug
      ORDER BY pa.sort_order`,
  );
  return rows;
}

export interface ProblemListRow {
  id: number;
  slug: string;
  lcNumber: number;
  title: string;
  difficulty: 'easy' | 'medium' | 'hard';
  pattern: string;
  sortOrder: number;
  approachCount: number;
  scenarioTitle: string;
}

/** Every problem in pattern order, then sortOrder, then lcNumber (FR-45, FR-54). */
export async function listProblems(db: Db = pool): Promise<ProblemListRow[]> {
  const { rows } = await db.query<ProblemListRow>(
    `SELECT pr.public_id AS id, pr.slug, pr.lc_number AS "lcNumber", pr.title, pr.difficulty, pr.pattern_slug AS pattern,
            pr.sort_order AS "sortOrder",
            (SELECT count(*)::int FROM approaches a WHERE a.problem_id = pr.id) AS "approachCount",
            (SELECT e.scenario->>'title' FROM examples e WHERE e.problem_id = pr.id AND e.idx = 1) AS "scenarioTitle"
       FROM problems pr
       JOIN patterns pa ON pa.slug = pr.pattern_slug
      ORDER BY pa.sort_order, pr.sort_order, pr.lc_number`,
  );
  return rows;
}

export interface ProblemRow {
  /** Internal row id (identity), only for joining children. */
  id: number;
  /** Public, stable problem id from content (D-057). */
  publicId: number;
  slug: string;
  lcNumber: number;
  title: string;
  difficulty: 'easy' | 'medium' | 'hard';
  patternSlug: string;
  patternName: string;
  leetcodeUrl: string;
  summary: string;
  hint: string;
  watchOut: string | null;
  io: { inputs: Array<{ name: string; type: string; description: string }>; output: unknown };
  constraints: string[];
  contentHash: string;
}

/** One problem by its public id (D-057) or by its slug (old links). */
export type ProblemRef = { id: number } | { slug: string };

export async function getProblem(ref: ProblemRef, db: Db = pool): Promise<ProblemRow | null> {
  const byId = 'id' in ref;
  const { rows } = await db.query<ProblemRow>(
    `SELECT pr.id, pr.public_id AS "publicId", pr.slug, pr.lc_number AS "lcNumber", pr.title, pr.difficulty, pr.pattern_slug AS "patternSlug",
            pa.name AS "patternName", pr.leetcode_url AS "leetcodeUrl", pr.summary, pr.hint,
            pr.watch_out AS "watchOut", pr.io, pr.constraints, pr.content_hash AS "contentHash"
       FROM problems pr
       JOIN patterns pa ON pa.slug = pr.pattern_slug
      WHERE ${byId ? 'pr.public_id = $1' : 'pr.slug = $1'}`,
    [byId ? ref.id : ref.slug],
  );
  return rows[0] ?? null;
}

export interface ExampleRow {
  idx: number;
  label: string;
  input: Record<string, unknown>;
  expected: unknown;
  scenario: Record<string, unknown>;
}

export async function listExamples(problemId: number, db: Db = pool): Promise<ExampleRow[]> {
  const { rows } = await db.query<ExampleRow>(
    'SELECT idx, label, input, expected, scenario FROM examples WHERE problem_id = $1 ORDER BY idx',
    [problemId],
  );
  return rows;
}

export interface ApproachRow {
  key: string;
  name: string;
  isDefault: boolean;
  insight: string;
  time: string;
  space: string;
  timeWhy: string;
  spaceWhy: string;
  snippets: Array<{ language: string; snippet: unknown }>;
}

export async function listApproaches(problemId: number, db: Db = pool): Promise<ApproachRow[]> {
  const { rows } = await db.query<ApproachRow>(
    `SELECT a.key, a.name, a.is_default AS "isDefault", a.insight, a.time, a.space, a.time_why AS "timeWhy",
            a.space_why AS "spaceWhy",
            COALESCE((SELECT json_agg(json_build_object('language', s.language, 'snippet', s.lines))
                        FROM snippets s WHERE s.approach_id = a.id), '[]') AS snippets
       FROM approaches a
      WHERE a.problem_id = $1
      ORDER BY a.sort_order`,
    [problemId],
  );
  return rows;
}
