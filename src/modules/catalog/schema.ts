import { z } from 'zod';

/**
 * Response shapes (docs/API.md). The serializer parses every 200 body with these, so field order and the absence
 * of extra fields are guaranteed by the schema.
 */

export const patternItem = z.object({
  slug: z.string(),
  name: z.string(),
  description: z.string(),
  sortOrder: z.number().int(),
  problemCount: z.number().int(),
});
export const patternList = z.array(patternItem);

export const problemListItem = z.object({
  id: z.number().int(),
  slug: z.string(),
  lcNumber: z.number().int(),
  title: z.string(),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  pattern: z.string(),
  sortOrder: z.number().int(),
  approachCount: z.number().int(),
  scenarioTitle: z.string(),
});
export const problemList = z.array(problemListItem);

const token = z.object({ t: z.enum(['kw', 'num', 'str', 'com', 'id', 'punct', 'ws']), v: z.string() });
const codeLine = z.object({ tokens: z.array(token), steps: z.array(z.string()) });
const codeBlock = z.object({ lines: z.array(codeLine) });
const snippet = z.object({
  lines: z.array(codeLine),
  helpers: codeBlock.nullable(),
  definitions: codeBlock.nullable(),
});

const scenario = z.object({
  icon: z.string(),
  title: z.string(),
  story: z.string(),
  names: z.record(z.string(), z.union([z.array(z.string()), z.record(z.string(), z.string())])).optional(),
  mapping: z.array(z.tuple([z.string(), z.string()])),
  narration: z.object({ goal: z.string(), answer: z.string(), watchOut: z.string().optional() }),
});

export const problemDetail = z.object({
  id: z.number().int(),
  slug: z.string(),
  lcNumber: z.number().int(),
  title: z.string(),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  pattern: z.object({ slug: z.string(), name: z.string() }),
  leetcodeUrl: z.string(),
  summary: z.string(),
  hint: z.string(),
  watchOut: z.string().nullable(),
  io: z.object({
    inputs: z.array(z.object({ name: z.string(), type: z.string(), description: z.string() })),
    output: z.object({ type: z.string(), description: z.string() }),
  }),
  constraints: z.array(z.string()),
  examples: z.array(
    z.object({
      idx: z.number().int(),
      label: z.string(),
      input: z.record(z.string(), z.json()),
      expected: z.json(),
      scenario,
    }),
  ),
  approaches: z.array(
    z.object({
      key: z.string(),
      name: z.string(),
      isDefault: z.boolean(),
      insight: z.string(),
      time: z.string(),
      space: z.string(),
      timeWhy: z.string(),
      spaceWhy: z.string(),
      snippets: z.object({ python: snippet, javascript: snippet, typescript: snippet }),
    }),
  ),
});
export type ProblemDetail = z.infer<typeof problemDetail>;
