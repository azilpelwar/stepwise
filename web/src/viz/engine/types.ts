/**
 * Visualization engine types (SPEC §7.1, §6.1, §8.3).
 *
 * Tracers and explainers produce plain data (frames). Primitives render one panel state each; the player walks the
 * frames. Everything here is serializable JSON so frames can be compared, snapshotted and checked in Vitest.
 */

/** Any JSON value. Frames, vars, results and inputs must stay inside this type. */
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** The nine element states of SPEC §6.1. */
export const VISUAL_STATES = [
  'default',
  'active',
  'compare',
  'range',
  'done',
  'found',
  'rejected',
  'ghost',
  'new',
] as const;
export type VisualState = (typeof VISUAL_STATES)[number];

/** Addresses one element of one panel: array index, map key, node id, `r,c` for grids and tables (SPEC §6.2). */
export type ElementRef = { panel: string; id: string };

export const EFFECT_KINDS = ['fly', 'link', 'fold'] as const;
export type EffectKind = (typeof EFFECT_KINDS)[number];

export type Effect =
  | { kind: 'fly'; from: ElementRef; to: ElementRef; label: string }
  | { kind: 'link'; from: ElementRef; to: ElementRef; state: 'found' | 'compare' | 'rejected' }
  | { kind: 'fold'; panel: string; from: string; to: string };

/**
 * State of one panel. Every primitive defines its own typed state with a literal `kind` (e.g. `ArrayViewState`,
 * SPEC §7.2) and registers a zod schema for it in `schemas/registry.ts`. The engine itself only relies on `kind`.
 */
export type PanelState = { kind: string; [key: string]: unknown };

export type CompareBars = { mine: number; optimal: number; mineLabel: string; optimalLabel: string };

export type Frame = {
  /** Step key; drives the code highlight. Must exist as a `#@` / `//@` marker in all three languages (EN-13). */
  step: string;
  /** One sentence, ≤ 140 chars (FR-42, EN-25). */
  narration: string;
  /** Full state of every panel the approach declares, not a diff (EN-2). */
  panels: Record<string, PanelState>;
  /** Variables panel rows in insertion order; names exactly as in code (FR-39, EN-15). */
  vars: Array<[name: string, value: Json]>;
  counter: { label: string; value: number };
  /** Played when entering this frame forward by exactly one step or during autoplay (VS-32). */
  effects?: Effect[];
  /** ≤ 30 chars (EN-25). */
  keyMoment?: { label: string };
  /** Comparison bars on the final frame of a non-default approach (FR-23, D-025). */
  compare?: CompareBars;
  /** Final frame only (EN-1). */
  result?: Json;
};

export const EXPLAINER_CHAPTERS = ['input', 'goal', 'answer', 'watch-out'] as const;
export type ExplainerChapter = (typeof EXPLAINER_CHAPTERS)[number];

export type ExplainerFrame = {
  chapter: ExplainerChapter;
  narration: string;
  /** Input/output panels only (FR-15, EN-8). */
  panels: Record<string, PanelState>;
  badge?: { label: string; value: Json; emphasized?: boolean };
  arcs?: Array<{ from: string; to: string; label: string; state: 'found' | 'rejected' }>;
  output?: Json;
};

/** Real-world scenario of an example (SPEC §8.3). */
export type Scenario = {
  icon: string;
  title: string;
  story: string;
  names?: Record<string, string[] | Record<string, string>>;
  mapping: Array<[string, string]>;
  narration: { goal: string; answer: string; watchOut?: string };
};

/** A problem's input: one entry per parameter, keyed by the parameter name in `io.inputs` (e.g. `nums`, `target`). */
export type ProblemInput = Record<string, Json>;

/** Options a tracer receives. `names` is absent for custom input (FR-41, EN-10). */
export type TraceOptions = { names?: Scenario['names'] };

/** `<approach>.trace.ts` default contract: pure and deterministic (EN-6). */
export type Tracer<I extends ProblemInput = ProblemInput> = (input: I, options?: TraceOptions) => Frame[];

/** What an explainer receives: one example (or custom input without scenario) plus the problem's watch-out. */
export type ExplainerInput<I extends ProblemInput = ProblemInput> = {
  input: I;
  expected: Json;
  scenario?: Scenario | null;
  watchOut?: string | null;
};

/** `explainer.ts` default contract: pure and deterministic (EN-6). */
export type Explainer<I extends ProblemInput = ProblemInput> = (example: ExplainerInput<I>) => ExplainerFrame[];

/** `reference.ts`: an independent solution used to check tracer results (EN-22). */
export type Reference<I extends ProblemInput = ProblemInput> = (input: I) => Json;

/** `inputs.ts` (D-007). */
export type InputsModule<I extends ProblemInput = ProblemInput> = {
  validate?: (input: unknown) => { ok: true } | { ok: false; errors: Record<string, string> };
  randomValid: (seed: number) => I;
};

export const LANGUAGES = ['python', 'javascript', 'typescript'] as const;
export type Language = (typeof LANGUAGES)[number];

/** One rule broken by a trace, an explainer or the content. `code` is the SPEC id (EN-1, EN-25, …). */
export type Violation = { code: string; message: string; frame?: number; context?: string };
