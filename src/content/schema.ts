import { z } from 'zod';

/**
 * zod schemas for the content files (SPEC §8, docs/CONTENT-FORMAT.md). Lengths are counted in Unicode code points,
 * the same unit as Postgres char_length(). Cross-field rules (names vs element count, input keys vs io, tests vs
 * examples, approach files) are checked in load.ts, which has the whole problem in view.
 */

export const SLUG = /^[a-z0-9-]+$/;
export const KEY = /^[a-z0-9-]+$/;

const len = (s: string) => [...s].length;

/** A trimmed, non-empty string of at most `max` code points. */
export const text = (max: number) =>
  z
    .string()
    .refine((s) => s.trim() !== '', { message: 'must not be empty' })
    .refine((s) => s === s.trim(), { message: 'must not start or end with whitespace' })
    .refine((s) => len(s) <= max, { message: `must be at most ${max} characters` });

export const slug = z.string().max(80).regex(SLUG, 'must match ^[a-z0-9-]+$');

export const patternsFile = z.strictObject({
  patterns: z
    .array(
      z.strictObject({
        slug,
        name: text(60),
        description: text(200),
        sortOrder: z.number().int().min(1),
      }),
    )
    .min(1),
});
export type PatternsFile = z.infer<typeof patternsFile>;

/**
 * content/problem-ids.json (D-057): the ledger of every problem id ever assigned. Append-only: an entry stays after
 * its problem is deleted, so an id is never reused and never moves to another problem.
 */
export const problemIdsFile = z.strictObject({
  problems: z.array(z.strictObject({ id: z.number().int().min(1).max(9999), slug })).min(1),
});
export type ProblemIdsFile = z.infer<typeof problemIdsFile>;

export const iconsFile = z.object({ icons: z.array(z.string().min(1)).min(1) });

const identifier = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/, 'must be an identifier');

/** Input types: the custom-input editors of SPEC §7.5. */
export const INPUT_TYPES = ['int', 'int[]', 'string', 'int[][]', 'grid', 'tree', 'list'] as const;
/** Output types the 13 problems return (SPEC §9): bool (P02, P09), int, int[], int[][] (P12), list (P06), tree (P07). */
export const OUTPUT_TYPES = ['int', 'int[]', 'int[][]', 'string', 'bool', 'list', 'tree'] as const;

export const ioSchema = z.strictObject({
  inputs: z
    .array(z.strictObject({ name: identifier, type: z.enum(INPUT_TYPES), description: text(140) }))
    .min(1)
    .max(6),
  output: z.strictObject({ type: z.enum(OUTPUT_TYPES), description: text(140) }),
});

const scenarioName = text(12);

export const scenarioSchema = z.strictObject({
  icon: z.string().min(1),
  title: text(40),
  story: text(140),
  names: z.record(z.string(), z.union([z.array(scenarioName), z.record(z.string(), scenarioName)])).optional(),
  mapping: z
    .array(z.tuple([text(30), text(60)]))
    .min(2, 'must have 2-4 rows')
    .max(4, 'must have 2-4 rows'),
  narration: z.strictObject({ goal: text(140), answer: text(140), watchOut: text(140).optional() }),
});
export type Scenario = z.infer<typeof scenarioSchema>;

export const exampleSchema = z.strictObject({
  label: z
    .string()
    .regex(/^(Example [1-3]|Edge: \S.{0,39})$/, 'must be "Example <n>" or "Edge: <edge>" (edge ≤ 40 characters)'),
  input: z.record(z.string(), z.json()),
  expected: z.json(),
  scenario: scenarioSchema,
});

export const approachSchema = z.strictObject({
  key: z.string().max(40).regex(KEY, 'must match ^[a-z0-9-]+$'),
  name: text(40),
  isDefault: z.boolean(),
  insight: text(220),
  time: text(30),
  space: text(30),
  timeWhy: text(160),
  spaceWhy: text(160),
});

export const metaSchema = z.strictObject({
  /** Stepwise's own short, stable problem number: the public URL is /p/<id> (D-057). Never reused or changed. */
  id: z.number().int().min(1).max(9999),
  lcNumber: z.number().int().min(1),
  title: text(100),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  pattern: slug,
  sortOrder: z.number().int().min(1),
  hint: text(160),
  watchOut: text(140).nullable().optional(),
  io: ioSchema,
  constraints: z.array(text(200)).min(1).max(10),
  approaches: z
    .array(approachSchema)
    .min(1, 'must have 1-3 approaches')
    .max(3, 'must have 1-3 approaches')
    .refine((a) => a.filter((x) => x.isDefault).length === 1, { message: 'exactly one approach must be the default' })
    .refine((a) => new Set(a.map((x) => x.key)).size === a.length, { message: 'approach keys must be unique' }),
  examples: z.array(exampleSchema).length(3, 'must have exactly 3 examples'),
});
export type Meta = z.infer<typeof metaSchema>;

export const testsSchema = z.strictObject({
  function: identifier,
  cases: z
    .array(
      z.strictObject({
        input: z.record(z.string(), z.json()),
        expected: z.json(),
        anyOrder: z.boolean().optional(),
      }),
    )
    .min(8, 'must have at least 8 cases (the 3 examples + 5 edge cases)'),
});
export type TestsFile = z.infer<typeof testsSchema>;

export const SUMMARY_MAX = 600;
