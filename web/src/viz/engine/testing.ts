/**
 * Shared problem test helper (D-016). Every `web/src/viz/problems/<slug>/<slug>.test.ts` calls it; it imports no
 * problem itself. Run it under Node (`// @vitest-environment node` at the top of the test file): it reads files.
 *
 * Contract
 * --------
 * `runProblemChecks(options)` → `{ violations, stats }`; `assertProblemChecks(options)` throws listing the
 * violations (first 25) when there is any. Options:
 * - `slug`: folder under `<contentDir>/problems/`.
 * - `contentDir`: defaults to the repo's `content/` (resolved from this file).
 * - `approaches`: one entry per approach in meta.json (same keys, any order):
 *   `{ key, trace, panelKinds: { <panel id>: <kind> }, effectKinds: [...motions used], counterLabel }`.
 *   `trace(input, { names })` must be pure (EN-6). `effectKinds` lists the signature's motions; every engine effect
 *   (`fly`/`link`/`fold`) the traces play must be listed, and every listed engine effect must be played at least once.
 * - `explainer(example)`: receives `{ input, expected, scenario, watchOut }`.
 * - `reference(input)`: independent solution (EN-22).
 * - `inputs`: `{ randomValid(seed), validate? }` (D-007).
 * - `compareResult` or `orderInsensitive: true` for "any order" answers (EN-3).
 * - `randomCount` (default 200) and `seedBase` (default 1).
 * - `leadPanel` / `leadPanelExempt`: EN-9 — the explainer shows this panel id and every non-exempt approach declares it.
 *
 * What it checks, per approach:
 * - meta.json approaches match `approaches`, exactly one default (FR-46); 3 examples (FR-48).
 * - Examples: `validate` accepts each input; `reference(input)` equals `expected`; the explainer passes
 *   `checkExplainer` (EN-8/EN-24); each trace, with and without scenario names (EN-10), passes `checkTrace` against
 *   `expected` (EN-1..EN-5, EN-7, EN-11, EN-25), with the counter label fixed and, for non-default approaches of a
 *   2+ approach problem, comparison bars on the final frame (FR-23). Tracing twice gives identical frames (EN-6).
 * - `randomCount` seeded random inputs: `validate` accepts them; each trace passes `checkTrace` against
 *   `reference(input)` (EN-22).
 * - Snippets `<approach>.py|.js|.ts`: `checkStepKeys` (EN-13, EN-14) on the steps emitted on examples + random
 *   inputs; `checkVarNames` (EN-15) on the example traces.
 * - `checkSignatures` (EN-26, VS-41) when there are 2+ approaches.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkExplainer,
  checkSignatures,
  checkStepKeys,
  checkTrace,
  checkVarNames,
  deepEqual,
  observedEffectKinds,
  unorderedEqual,
  type ResultComparator,
} from './checks';
import { seedList } from './random';
import { LANGUAGE_EXTENSIONS, parseSnippet } from './snippets';
import {
  EFFECT_KINDS,
  LANGUAGES,
  type Explainer,
  type Frame,
  type InputsModule,
  type Json,
  type Language,
  type ProblemInput,
  type Reference,
  type Scenario,
  type Tracer,
  type Violation,
} from './types';

export type ApproachUnderTest = {
  key: string;
  trace: Tracer;
  panelKinds: Record<string, string>;
  effectKinds: readonly string[];
  counterLabel: string;
};

export type ProblemCheckOptions = {
  slug: string;
  contentDir?: string;
  approaches: readonly ApproachUnderTest[];
  explainer: Explainer;
  reference: Reference;
  inputs: InputsModule;
  compareResult?: ResultComparator;
  orderInsensitive?: boolean;
  randomCount?: number;
  seedBase?: number;
  leadPanel?: string;
  leadPanelExempt?: readonly string[];
};

export type ProblemCheckReport = {
  violations: Violation[];
  stats: { examples: number; randomInputs: number; traces: number; frames: number };
};

type MetaExample = { label?: string; input: ProblemInput; expected: Json; scenario?: Scenario | null };
type Meta = {
  watchOut?: string | null;
  approaches: Array<{ key: string; isDefault?: boolean }>;
  examples: MetaExample[];
};

export const DEFAULT_CONTENT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../content');

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8')) as unknown;
}

function loadMeta(path: string, out: Violation[]): Meta | null {
  if (!existsSync(path)) {
    out.push({ code: 'CT-5', message: `missing ${path}` });
    return null;
  }
  const raw = readJson(path) as Partial<Meta>;
  if (!Array.isArray(raw.approaches) || !Array.isArray(raw.examples)) {
    out.push({ code: 'CT-5', message: `${path}: approaches and examples must be arrays` });
    return null;
  }
  return raw as Meta;
}

function safely<T>(fn: () => T, onError: (e: unknown) => void): T | undefined {
  try {
    return fn();
  } catch (e) {
    onError(e);
    return undefined;
  }
}

function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function runProblemChecks(options: ProblemCheckOptions): ProblemCheckReport {
  const violations: Violation[] = [];
  const stats = { examples: 0, randomInputs: 0, traces: 0, frames: 0 };
  const push = (context: string, list: Violation[]) => {
    for (const v of list) violations.push({ ...v, context: v.context ? `${context} · ${v.context}` : context });
  };
  const compare: ResultComparator = options.compareResult ?? (options.orderInsensitive ? unorderedEqual : deepEqual);

  const dir = join(options.contentDir ?? DEFAULT_CONTENT_DIR, 'problems', options.slug);
  const meta = loadMeta(join(dir, 'meta.json'), violations);
  if (!meta) return { violations, stats };

  // ---- content shape
  const metaKeys = meta.approaches.map((a) => a.key).sort();
  const givenKeys = options.approaches.map((a) => a.key).sort();
  if (!deepEqual(metaKeys, givenKeys)) {
    push('meta.json', [
      { code: 'FR-46', message: `approaches ${JSON.stringify(metaKeys)} ≠ tested ${JSON.stringify(givenKeys)}` },
    ]);
  }
  const defaults = meta.approaches.filter((a) => a.isDefault === true);
  if (defaults.length !== 1)
    push('meta.json', [{ code: 'FR-46', message: `${defaults.length} default approaches (need 1)` }]);
  const defaultKey = defaults[0]?.key;
  if (meta.examples.length !== 3)
    push('meta.json', [{ code: 'FR-48', message: `${meta.examples.length} examples (need 3)` }]);
  const hasWatchOut = typeof meta.watchOut === 'string' && meta.watchOut.length > 0;
  const multi = options.approaches.length > 1;

  // ---- per approach collectors
  const emittedAll = new Map<string, Set<string>>();
  const emittedExamples = new Map<string, Set<string>>();
  const exampleTraces = new Map<string, Frame[][]>();
  const allTraces = new Map<string, Frame[][]>();
  for (const a of options.approaches) {
    emittedAll.set(a.key, new Set());
    emittedExamples.set(a.key, new Set());
    exampleTraces.set(a.key, []);
    allTraces.set(a.key, []);
  }

  const runTrace = (
    a: ApproachUnderTest,
    input: ProblemInput,
    expected: Json,
    context: string,
    names?: Scenario['names'],
  ) => {
    const frames = safely(
      () => a.trace(structuredClone(input), names ? { names } : {}),
      (e) => push(context, [{ code: 'EN-6', message: `tracer threw: ${errText(e)}` }]),
    );
    if (!frames) return undefined;
    stats.traces++;
    stats.frames += frames.length;
    push(
      context,
      checkTrace(frames, {
        declaredPanels: a.panelKinds,
        expected,
        compareResult: compare,
        counterLabel: a.counterLabel,
        requireCompare: multi && a.key !== defaultKey,
      }),
    );
    for (const f of frames) emittedAll.get(a.key)?.add(f.step);
    allTraces.get(a.key)?.push(frames);
    return frames;
  };

  // ---- examples
  meta.examples.forEach((ex, n) => {
    const label = ex.label ?? `Example ${n + 1}`;
    stats.examples++;
    if (options.inputs.validate) {
      const v = safely(
        () => options.inputs.validate?.(ex.input),
        (e) => push(label, [{ code: 'EN-21', message: `validate threw: ${errText(e)}` }]),
      );
      if (v && !v.ok) push(label, [{ code: 'EN-21', message: `example input rejected: ${JSON.stringify(v.errors)}` }]);
    }
    const ref = safely(
      () => options.reference(structuredClone(ex.input)),
      (e) => push(label, [{ code: 'EN-22', message: `reference threw: ${errText(e)}` }]),
    );
    if (ref !== undefined && !compare(ref, ex.expected)) {
      push(label, [
        { code: 'EN-22', message: `reference ${JSON.stringify(ref)} ≠ expected ${JSON.stringify(ex.expected)}` },
      ]);
    }

    const explainerFrames = safely(
      () =>
        options.explainer({
          input: structuredClone(ex.input),
          expected: ex.expected,
          scenario: ex.scenario ?? null,
          watchOut: meta.watchOut ?? null,
        }),
      (e) => push(`${label} · explainer`, [{ code: 'EN-6', message: `explainer threw: ${errText(e)}` }]),
    );
    if (explainerFrames) {
      push(
        `${label} · explainer`,
        checkExplainer(explainerFrames, {
          expected: ex.expected,
          hasWatchOut,
          scenarioNarration: ex.scenario?.narration ?? null,
          compareResult: compare,
        }),
      );
      if (options.leadPanel && !explainerFrames.every((f) => options.leadPanel! in f.panels)) {
        push(`${label} · explainer`, [
          { code: 'EN-9', message: `lead panel "${options.leadPanel}" missing from a frame` },
        ]);
      }
    }

    for (const a of options.approaches) {
      const ctx = `${label} · ${a.key}`;
      const frames = runTrace(a, ex.input, ex.expected, ctx, ex.scenario?.names);
      if (!frames) continue;
      for (const f of frames) emittedExamples.get(a.key)?.add(f.step);
      exampleTraces.get(a.key)?.push(frames);
      // EN-6: deterministic.
      const again = safely(
        () => a.trace(structuredClone(ex.input), ex.scenario?.names ? { names: ex.scenario.names } : {}),
        () => undefined,
      );
      if (!deepEqual(JSON.parse(JSON.stringify(frames)), JSON.parse(JSON.stringify(again ?? null)))) {
        push(ctx, [{ code: 'EN-6', message: 'tracing the same input twice gave different frames' }]);
      }
      // EN-10: reads correctly without scenario names (custom input).
      if (ex.scenario?.names) runTrace(a, ex.input, ex.expected, `${ctx} (no names)`);
    }
  });

  // ---- random inputs (EN-13, EN-22)
  for (const seed of seedList(options.randomCount ?? 200, options.seedBase ?? 1)) {
    const ctx = `random seed ${seed}`;
    const input = safely(
      () => options.inputs.randomValid(seed),
      (e) => push(ctx, [{ code: 'EN-22', message: `randomValid threw: ${errText(e)}` }]),
    );
    if (!input) continue;
    stats.randomInputs++;
    if (options.inputs.validate) {
      const v = safely(
        () => options.inputs.validate?.(input),
        (e) => push(ctx, [{ code: 'EN-21', message: `validate threw: ${errText(e)}` }]),
      );
      if (v && !v.ok)
        push(ctx, [
          {
            code: 'EN-21',
            message: `randomValid produced an invalid input ${JSON.stringify(input)}: ${JSON.stringify(v.errors)}`,
          },
        ]);
    }
    const expected = safely(
      () => options.reference(structuredClone(input)),
      (e) => push(ctx, [{ code: 'EN-22', message: `reference threw: ${errText(e)}` }]),
    );
    if (expected === undefined) continue;
    for (const a of options.approaches)
      runTrace(a, input, expected, `${ctx} · ${a.key} · input ${JSON.stringify(input)}`);
  }

  // ---- snippets (EN-13, EN-14, EN-15)
  for (const a of options.approaches) {
    const keys: Partial<Record<Language, string[]>> = {};
    const code: Partial<Record<Language, string>> = {};
    for (const lang of LANGUAGES) {
      const file = join(dir, `${a.key}.${LANGUAGE_EXTENSIONS[lang]}`);
      if (!existsSync(file)) continue;
      const source = readFileSync(file, 'utf8');
      const parsed = safely(
        () => parseSnippet(source, lang),
        (e) => push(`${a.key}.${LANGUAGE_EXTENSIONS[lang]}`, [{ code: 'EN-12', message: errText(e) }]),
      );
      if (!parsed) continue;
      keys[lang] = parsed.stepKeys;
      code[lang] = source;
    }
    push(
      `${a.key} · step keys`,
      checkStepKeys({ all: emittedAll.get(a.key) ?? [], examples: emittedExamples.get(a.key) ?? [] }, keys),
    );
    push(`${a.key} · names`, checkVarNames(exampleTraces.get(a.key) ?? [], code));

    // Declared motions vs played engine effects.
    const played = observedEffectKinds(allTraces.get(a.key) ?? []);
    for (const k of played) {
      if (!a.effectKinds.includes(k))
        push(`${a.key} · signature`, [{ code: 'EN-26', message: `plays "${k}" but does not declare it` }]);
    }
    for (const k of a.effectKinds) {
      if ((EFFECT_KINDS as readonly string[]).includes(k) && !played.has(k)) {
        push(`${a.key} · signature`, [{ code: 'EN-26', message: `declares "${k}" but never plays it` }]);
      }
    }
    if (options.leadPanel && !(options.leadPanelExempt ?? []).includes(a.key) && !(options.leadPanel in a.panelKinds)) {
      push(`${a.key} · lead panel`, [{ code: 'EN-9', message: `does not declare lead panel "${options.leadPanel}"` }]);
    }
  }

  if (multi) push('signatures', checkSignatures(options.approaches));
  return { violations, stats };
}

export function formatViolations(violations: readonly Violation[], limit = 25): string {
  const lines = violations
    .slice(0, limit)
    .map(
      (v) =>
        `- [${v.code}]${v.context ? ` ${v.context}` : ''}${v.frame !== undefined ? ` · frame ${v.frame}` : ''}: ${v.message}`,
    );
  if (violations.length > limit) lines.push(`… and ${violations.length - limit} more`);
  return lines.join('\n');
}

/** Runs `runProblemChecks` and throws when any violation is found. */
export function assertProblemChecks(options: ProblemCheckOptions): ProblemCheckReport {
  const report = runProblemChecks(options);
  if (report.violations.length > 0) {
    throw new Error(
      `${options.slug}: ${report.violations.length} violation(s)\n${formatViolations(report.violations)}`,
    );
  }
  return report;
}
