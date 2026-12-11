import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import type { z } from 'zod';
import {
  iconsFile,
  metaSchema,
  patternsFile,
  problemIdsFile,
  SLUG,
  SUMMARY_MAX,
  testsSchema,
  type Meta,
  type PatternsFile,
  type Scenario,
} from './schema.js';
import { LANGUAGE_EXTENSIONS, LANGUAGES, parseSnippet, SnippetError, type Language, type Snippet } from './tokenize.js';

/**
 * Reads and validates content/ (SPEC §8.4, CT-5). Every problem is reported as "<file>: <field>: <reason>",
 * one per line, and loading fails if there is any. The result is everything the seeder writes, with hashes.
 */

/** Bump when the parsed shape changes (e.g. tokenizer rules), so unchanged files still re-seed. */
export const CONTENT_FORMAT_VERSION = 2;

export interface LoadedSnippet {
  language: Language;
  snippet: Snippet;
  /** Keys outside helper/definition regions: the ones EN-14 (init/return) and the cross-language check read. */
  stepKeys: string[];
  /** Keys inside helper/definition regions. */
  regionStepKeys: string[];
  sourceHash: string;
}
export interface LoadedApproach {
  key: string;
  name: string;
  isDefault: boolean;
  insight: string;
  time: string;
  space: string;
  timeWhy: string;
  spaceWhy: string;
  sortOrder: number;
  snippets: LoadedSnippet[];
}
export interface LoadedExample {
  idx: number;
  label: string;
  input: Record<string, unknown>;
  expected: unknown;
  scenario: Scenario;
}
export interface LoadedProblem {
  /** Stepwise's own problem number (meta.json `id`, D-057). */
  id: number;
  slug: string;
  lcNumber: number;
  title: string;
  difficulty: 'easy' | 'medium' | 'hard';
  pattern: string;
  sortOrder: number;
  leetcodeUrl: string;
  summary: string;
  hint: string;
  watchOut: string | null;
  io: Meta['io'];
  constraints: string[];
  approaches: LoadedApproach[];
  examples: LoadedExample[];
  /** sha256 of the problem's normalized content (incl. its pattern's name): the problem ETag. */
  contentHash: string;
}
export interface ContentBundle {
  patterns: PatternsFile['patterns'];
  problems: LoadedProblem[];
  patternsHash: string;
  /** sha256 over the whole normalized bundle; the seeder skips when it equals content_state.content_hash. */
  contentHash: string;
}

export class ContentError extends Error {
  constructor(readonly issues: string[]) {
    super(`Invalid content:\n${issues.join('\n')}`);
    this.name = 'ContentError';
  }
}

const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');

/** Canonical JSON (sorted object keys) so hashes do not depend on key order. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function fieldPath(p: PropertyKey[]): string {
  return p.length === 0 ? '(root)' : p.map(String).join('.');
}

class Issues {
  readonly list: string[] = [];
  add(file: string, field: string, reason: string) {
    this.list.push(`${file}: ${field}: ${reason}`);
  }
  zod(file: string, err: z.ZodError) {
    for (const i of err.issues) this.add(file, fieldPath(i.path), i.message);
  }
}

async function exists(p: string): Promise<boolean> {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

/** Reads and JSON-parses a file, recording a "<file>: (root): ..." issue on failure. */
async function readJson(abs: string, rel: string, issues: Issues): Promise<unknown> {
  let raw: string;
  try {
    raw = await readFile(abs, 'utf8');
  } catch {
    issues.add(rel, '(file)', 'file is missing');
    return undefined;
  }
  try {
    return JSON.parse(raw) as unknown;
  } catch (err) {
    issues.add(rel, '(root)', `invalid JSON (${(err as Error).message})`);
    return undefined;
  }
}

/** Number of elements an input value has, for scenario names (array length, string length), or null. */
function elementCount(value: unknown): number | null {
  if (Array.isArray(value)) return value.length;
  if (typeof value === 'string') return [...value].length;
  return null;
}

/** Every scalar value an input holds (nested arrays flattened, string characters split), as strings. */
function valuesOf(value: unknown): Set<string> {
  const out = new Set<string>();
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (typeof v === 'string') for (const ch of v) out.add(ch);
    else if (typeof v === 'number' || typeof v === 'boolean') out.add(String(v));
  };
  walk(value);
  return out;
}

const sameJson = (a: unknown, b: unknown) => canonical(a) === canonical(b);

/** Function name as each language's LeetCode-style signature declares it (EN-16). */
const SIGNATURE: Record<Language, (fn: string) => RegExp> = {
  python: (fn) => new RegExp(`^\\s*def ${fn}\\(self\\b`, 'm'),
  javascript: (fn) => new RegExp(`^var ${fn} = function\\s*\\(`, 'm'),
  typescript: (fn) => new RegExp(`^function ${fn}\\s*[(<]`, 'm'),
};

async function loadProblem(
  root: string,
  slugName: string,
  patterns: Map<string, { name: string }>,
  icons: Set<string>,
  issues: Issues,
): Promise<LoadedProblem | null> {
  const dir = path.join(root, 'problems', slugName);
  const rel = (f: string) => `content/problems/${slugName}/${f}`;
  const before = issues.list.length;

  if (!SLUG.test(slugName) || slugName.length > 80) {
    issues.add(`content/problems/${slugName}`, '(directory)', 'problem directory name must match ^[a-z0-9-]+$');
  } else if (!/[a-z]/.test(slugName)) {
    // /p/<digits> is a problem id (D-057), so a slug must never be all digits.
    issues.add(`content/problems/${slugName}`, '(directory)', 'problem directory name must contain a letter');
    return null;
  }

  const metaRaw = await readJson(path.join(dir, 'meta.json'), rel('meta.json'), issues);
  const testsRaw = await readJson(path.join(dir, 'tests.json'), rel('tests.json'), issues);
  let summary = '';
  try {
    summary = (await readFile(path.join(dir, 'summary.md'), 'utf8')).trim();
    if (summary === '') issues.add(rel('summary.md'), 'summary', 'must not be empty');
    const n = [...summary].length;
    if (n > SUMMARY_MAX)
      issues.add(rel('summary.md'), 'summary', `must be at most ${SUMMARY_MAX} characters (has ${n})`);
  } catch {
    issues.add(rel('summary.md'), '(file)', 'file is missing');
  }

  if (metaRaw === undefined) return null;
  const metaParsed = metaSchema.safeParse(metaRaw);
  if (!metaParsed.success) {
    issues.zod(rel('meta.json'), metaParsed.error);
    return null;
  }
  const meta = metaParsed.data;
  const m = rel('meta.json');

  const pattern = patterns.get(meta.pattern);
  if (!pattern) issues.add(m, 'pattern', `unknown pattern "${meta.pattern}" (not in content/patterns.json)`);

  const inputNames = meta.io.inputs.map((i) => i.name);
  if (new Set(inputNames).size !== inputNames.length) issues.add(m, 'io.inputs', 'input names must be unique');
  const checkInputKeys = (file: string, field: string, input: Record<string, unknown>) => {
    const keys = Object.keys(input).sort();
    const want = [...inputNames].sort();
    if (!sameJson(keys, want)) issues.add(file, field, `keys must be exactly the io inputs (${inputNames.join(', ')})`);
  };

  // Examples and scenarios (FR-48, §8.3).
  meta.examples.forEach((ex, n) => {
    const f = `examples.${n}`;
    const wantLabel = n < 2 ? `Example ${n + 1}` : null;
    if (wantLabel && ex.label !== wantLabel) issues.add(m, `${f}.label`, `must be "${wantLabel}"`);
    if (!wantLabel && !/^(Example 3|Edge: .+)$/.test(ex.label)) {
      issues.add(m, `${f}.label`, 'must be "Example 3" or "Edge: <edge>"');
    }
    checkInputKeys(m, `${f}.input`, ex.input);
    const sc = ex.scenario;
    if (!icons.has(sc.icon))
      issues.add(m, `${f}.scenario.icon`, `unknown icon "${sc.icon}" (not in content/icons.json)`);
    for (const [name, names] of Object.entries(sc.names ?? {})) {
      if (!inputNames.includes(name)) {
        issues.add(m, `${f}.scenario.names.${name}`, 'must name an input');
        continue;
      }
      if (Array.isArray(names)) {
        const count = elementCount(ex.input[name]);
        if (count === null) issues.add(m, `${f}.scenario.names.${name}`, 'input has no elements to name');
        else if (names.length !== count) {
          issues.add(
            m,
            `${f}.scenario.names.${name}`,
            `must have one name per element (${count}), has ${names.length}`,
          );
        }
      } else {
        // Object form names values, not positions: every key must be a value present in this input.
        const present = valuesOf(ex.input[name]);
        for (const key of Object.keys(names)) {
          if (!present.has(key)) {
            issues.add(m, `${f}.scenario.names.${name}.${key}`, `"${key}" is not a value in input "${name}"`);
          }
        }
      }
    }
    sc.mapping.forEach(([from], r) => {
      if (from !== 'answer' && !inputNames.includes(from)) {
        issues.add(m, `${f}.scenario.mapping.${r}.0`, `must be an input name or "answer"`);
      }
    });
  });

  // Tests (EN-23): ≥ 8 cases, the 3 examples among them.
  let fnName: string | null = null;
  if (testsRaw !== undefined) {
    const t = testsSchema.safeParse(testsRaw);
    if (!t.success) issues.zod(rel('tests.json'), t.error);
    else {
      fnName = t.data.function;
      t.data.cases.forEach((c, n) => checkInputKeys(rel('tests.json'), `cases.${n}.input`, c.input));
      meta.examples.forEach((ex, n) => {
        if (!t.data.cases.some((c) => sameJson(c.input, ex.input) && sameJson(c.expected, ex.expected))) {
          issues.add(rel('tests.json'), 'cases', `must include example ${n + 1} (same input and expected)`);
        }
      });
    }
  }

  // Code files: <approach>.py|.js|.ts for every approach, nothing else (FR-47, EN-12, EN-14, EN-16).
  const known = new Set(['meta.json', 'summary.md', 'tests.json']);
  const approaches: LoadedApproach[] = [];
  for (const [n, a] of meta.approaches.entries()) {
    const snippets: LoadedSnippet[] = [];
    for (const language of LANGUAGES) {
      const file = `${a.key}.${LANGUAGE_EXTENSIONS[language]}`;
      known.add(file);
      let source: string;
      try {
        source = await readFile(path.join(dir, file), 'utf8');
      } catch {
        issues.add(rel(file), '(file)', `file is missing (approach "${a.key}" needs ${language} code)`);
        continue;
      }
      try {
        const parsed = parseSnippet(language, source);
        for (const k of ['init', 'return']) {
          if (!parsed.stepKeys.includes(k)) issues.add(rel(file), 'steps', `step "${k}" is missing (EN-14)`);
        }
        if (fnName && !SIGNATURE[language](fnName).test(source)) {
          issues.add(rel(file), 'signature', `must declare ${fnName} in LeetCode style (EN-16)`);
        }
        snippets.push({ language, ...parsed, sourceHash: sha256(source) });
      } catch (err) {
        if (err instanceof SnippetError) issues.add(rel(file), err.field, err.message);
        else throw err;
      }
    }
    if (snippets.length === LANGUAGES.length) {
      const sets = snippets.map((s) => [...s.stepKeys].sort().join(','));
      if (new Set(sets).size !== 1) {
        issues.add(
          rel(`${a.key}.*`),
          'steps',
          `step keys differ between languages (${snippets.map((s) => `${s.language}: ${s.stepKeys.join(' ')}`).join('; ')})`,
        );
      }
    }
    approaches.push({ ...a, sortOrder: n + 1, snippets });
  }
  for (const f of await readdir(dir)) {
    if (!known.has(f)) issues.add(rel(f), '(file)', 'unexpected file (no approach with this key)');
  }

  if (issues.list.length !== before || !pattern) return null;

  const problem: Omit<LoadedProblem, 'contentHash'> = {
    id: meta.id,
    slug: slugName,
    lcNumber: meta.lcNumber,
    title: meta.title,
    difficulty: meta.difficulty,
    pattern: meta.pattern,
    sortOrder: meta.sortOrder,
    leetcodeUrl: `https://leetcode.com/problems/${slugName}/`,
    summary,
    hint: meta.hint,
    watchOut: meta.watchOut ?? null,
    io: meta.io,
    constraints: meta.constraints,
    approaches,
    examples: meta.examples.map((ex, n) => ({ idx: n + 1, ...ex, input: ex.input as Record<string, unknown> })),
  };
  const contentHash = sha256(
    canonical({ v: CONTENT_FORMAT_VERSION, pattern: { slug: meta.pattern, name: pattern.name }, problem }),
  );
  return { ...problem, contentHash };
}

/** Loads content/ from `root`. Throws ContentError listing every "<file>: <field>: <reason>" found. */
export async function loadContent(root: string): Promise<ContentBundle> {
  const issues = new Issues();

  const iconsRaw = await readJson(path.join(root, 'icons.json'), 'content/icons.json', issues);
  const iconsParsed = iconsRaw === undefined ? null : iconsFile.safeParse(iconsRaw);
  if (iconsParsed && !iconsParsed.success) issues.zod('content/icons.json', iconsParsed.error);
  const icons = new Set(iconsParsed?.success ? iconsParsed.data.icons : []);

  const patternsRaw = await readJson(path.join(root, 'patterns.json'), 'content/patterns.json', issues);
  const patternsParsed = patternsRaw === undefined ? null : patternsFile.safeParse(patternsRaw);
  let patterns: PatternsFile['patterns'] = [];
  if (patternsParsed && !patternsParsed.success) issues.zod('content/patterns.json', patternsParsed.error);
  else if (patternsParsed) {
    patterns = patternsParsed.data.patterns;
    const dup = (xs: unknown[]) => xs.length !== new Set(xs).size;
    if (dup(patterns.map((p) => p.slug))) issues.add('content/patterns.json', 'patterns', 'slugs must be unique');
    if (dup(patterns.map((p) => p.sortOrder))) {
      issues.add('content/patterns.json', 'patterns', 'sortOrder values must be unique');
    }
  }
  const patternMap = new Map(patterns.map((p) => [p.slug, p]));

  // The id ledger (D-057): every id ever assigned, append-only.
  const idsRaw = await readJson(path.join(root, 'problem-ids.json'), 'content/problem-ids.json', issues);
  const idsParsed = idsRaw === undefined ? null : problemIdsFile.safeParse(idsRaw);
  const ledgerById = new Map<number, string>();
  const ledgerBySlug = new Map<string, number>();
  if (idsParsed && !idsParsed.success) issues.zod('content/problem-ids.json', idsParsed.error);
  else if (idsParsed) {
    for (const { id, slug } of idsParsed.data.problems) {
      // The first entry wins: a later duplicate can never take over an id or a slug.
      if (ledgerById.has(id)) issues.add('content/problem-ids.json', 'problems', `id ${id} is listed twice`);
      else ledgerById.set(id, slug);
      if (ledgerBySlug.has(slug)) issues.add('content/problem-ids.json', 'problems', `slug ${slug} is listed twice`);
      else ledgerBySlug.set(slug, id);
    }
  }

  const problemsDir = path.join(root, 'problems');
  const slugs = (await exists(problemsDir))
    ? (await readdir(problemsDir, { withFileTypes: true }))
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
        .sort()
    : [];

  const problems: LoadedProblem[] = [];
  for (const s of slugs) {
    const p = await loadProblem(root, s, patternMap, icons, issues);
    if (p) problems.push(p);
  }

  // Uniqueness across problems.
  const seenId = new Map<number, string>();
  const seenLc = new Map<number, string>();
  const seenOrder = new Map<string, string>();
  for (const p of problems) {
    const id = seenId.get(p.id);
    if (id) issues.add(`content/problems/${p.slug}/meta.json`, 'id', `already used by ${id}`);
    seenId.set(p.id, p.slug);
    if (idsParsed?.success) {
      const owner = ledgerById.get(p.id);
      const assigned = ledgerBySlug.get(p.slug);
      if (assigned !== undefined && assigned !== p.id) {
        issues.add(`content/problems/${p.slug}/meta.json`, 'id', `must stay ${assigned} (ids never change, D-057)`);
      } else if (owner !== undefined && owner !== p.slug) {
        issues.add(`content/problems/${p.slug}/meta.json`, 'id', `${p.id} belongs to ${owner} (ids are never reused)`);
      } else if (owner === undefined) {
        issues.add(
          `content/problems/${p.slug}/meta.json`,
          'id',
          `${p.id} is not in content/problem-ids.json (add { "id": ${p.id}, "slug": "${p.slug}" })`,
        );
      }
    }
    const lc = seenLc.get(p.lcNumber);
    if (lc) issues.add(`content/problems/${p.slug}/meta.json`, 'lcNumber', `already used by ${lc}`);
    seenLc.set(p.lcNumber, p.slug);
    const k = `${p.pattern}:${p.sortOrder}`;
    const so = seenOrder.get(k);
    if (so) issues.add(`content/problems/${p.slug}/meta.json`, 'sortOrder', `already used by ${so} in ${p.pattern}`);
    seenOrder.set(k, p.slug);
  }

  if (issues.list.length > 0) throw new ContentError(issues.list);

  const patternsHash = sha256(canonical({ v: CONTENT_FORMAT_VERSION, patterns }));
  const contentHash = sha256(canonical({ patternsHash, problems: problems.map((p) => [p.slug, p.contentHash]) }));
  return { patterns, problems, patternsHash, contentHash };
}
