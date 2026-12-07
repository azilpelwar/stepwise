/**
 * Engine invariant checks (SPEC §7.1, §7.3, §7.6, VS-41, FR-23). Each function returns a list of violations (empty =
 * pass) so tests can assert on exact codes and `testing.ts` can aggregate them per problem.
 */
import { isExplainerKind, panelElementIds, validatePanel } from './schemas/registry';
import { pointerInBounds } from './schemas/base';
import { codeOnly, parseSnippet } from './snippets';
import {
  EXPLAINER_CHAPTERS,
  LANGUAGES,
  type Effect,
  type ElementRef,
  type ExplainerFrame,
  type Frame,
  type Json,
  type Language,
  type PanelState,
  type Scenario,
  type Violation,
} from './types';

export const MAX_FRAMES = 2000;
export const MAX_NARRATION = 140;
export const MAX_KEY_MOMENT = 30;
export const EXPLAINER_MIN_FRAMES = 6;
export const EXPLAINER_MAX_FRAMES = 20;
/** FR-23 / D-025 labels of the comparison key moment. */
export const COMPARE_LABEL_RE = /^Same answer, (more work|(more|less|same) memory)$/;

export type ResultComparator = (actual: Json | undefined, expected: Json) => boolean;

// ---------------------------------------------------------------- helpers

/** Structural equality of JSON values (key order ignored, array order kept). */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => deepEqual(v, b[i]));
  }
  const ao = a as Record<string, unknown>;
  const bo = b as Record<string, unknown>;
  const ak = Object.keys(ao);
  const bk = Object.keys(bo);
  return ak.length === bk.length && ak.every((k) => Object.hasOwn(bo, k) && deepEqual(ao[k], bo[k]));
}

function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v);
}

/** Equality that ignores the order of a top-level array ("any order is accepted", e.g. P13). */
export function unorderedEqual(a: unknown, b: unknown): boolean {
  if (!Array.isArray(a) || !Array.isArray(b)) return deepEqual(a, b);
  if (a.length !== b.length) return false;
  const sa = a.map(canonical).sort();
  const sb = b.map(canonical).sort();
  return sa.every((v, i) => v === sb[i]);
}

/** true when a value is plain JSON (finite numbers, no undefined, functions, Maps, class instances). */
export function isJson(v: unknown): v is Json {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return true;
  if (typeof v === 'number') return Number.isFinite(v);
  if (Array.isArray(v)) return v.every(isJson);
  if (typeof v === 'object') {
    const proto = Object.getPrototypeOf(v) as unknown;
    if (proto !== Object.prototype && proto !== null) return false;
    return Object.values(v as Record<string, unknown>).every(isJson);
  }
  return false;
}

function show(v: unknown): string {
  const s = JSON.stringify(v);
  return s === undefined ? 'undefined' : s.length > 80 ? `${s.slice(0, 77)}...` : s;
}

function checkPanelsValid(panels: Record<string, PanelState>, frame: number, out: Violation[]): void {
  for (const [id, state] of Object.entries(panels)) {
    const v = validatePanel(state);
    let schemaFlaggedBounds = false;
    if (!v.ok) {
      for (const e of v.errors) {
        if (e.includes('EN-11')) schemaFlaggedBounds = true;
        out.push({ code: e.includes('EN-11') ? 'EN-11' : 'EN-25', frame, message: `panel "${id}": ${e}` });
      }
    }
    if (!schemaFlaggedBounds) checkGenericPointerBounds(id, state, frame, out);
  }
}

/**
 * EN-11 for every panel that has `pointers` and `cells`, whether or not its schema opted in to
 * `refinePointerBounds`: each pointer index must be in `[-1, cells.length]`.
 */
function checkGenericPointerBounds(id: string, state: PanelState, frame: number, out: Violation[]): void {
  const { pointers, cells } = state as { pointers?: unknown; cells?: unknown };
  if (!Array.isArray(pointers) || !Array.isArray(cells)) return;
  for (const p of pointers) {
    if (!p || typeof p !== 'object') continue;
    const { name, index } = p as { name?: unknown; index?: unknown };
    if (typeof index !== 'number') continue;
    if (!pointerInBounds(index, cells.length)) {
      out.push({
        code: 'EN-11',
        frame,
        message: `panel "${id}": EN-11: pointer "${String(name)}" index ${index} is outside [-1, ${cells.length}]`,
      });
    }
  }
}

function checkNarration(narration: unknown, frame: number, out: Violation[]): void {
  if (typeof narration !== 'string' || narration.trim().length === 0) {
    out.push({ code: 'EN-25', frame, message: 'narration is empty' });
  } else if ([...narration].length > MAX_NARRATION) {
    out.push({ code: 'EN-25', frame, message: `narration is ${[...narration].length} chars (max ${MAX_NARRATION})` });
  }
}

// ---------------------------------------------------------------- trace

export type CheckTraceOptions = {
  /** Panel id → kind the approach declares (EN-2). */
  declaredPanels: Record<string, string>;
  /** The expected result (example's `expected`, or the reference's answer for random inputs) (EN-3). */
  expected: Json;
  compareResult?: ResultComparator;
  /** When set, every frame's counter label must equal it (what the counter measures, VS-41). */
  counterLabel?: string;
  /** FR-23: final frame must be a comparison key moment with bars (non-default approaches of 2+ approach problems). */
  requireCompare?: boolean;
  maxFrames?: number;
};

function refExists(frame: Frame, ref: ElementRef | undefined): string | null {
  if (!ref || typeof ref.panel !== 'string' || typeof ref.id !== 'string') return 'malformed element ref';
  const panel = frame.panels[ref.panel];
  if (!panel) return `panel "${ref.panel}" does not exist`;
  if (!panelElementIds(panel).has(ref.id)) return `element "${ref.id}" does not exist in panel "${ref.panel}"`;
  return null;
}

function checkEffect(frame: Frame, effect: Effect, i: number, out: Violation[]): void {
  const bad = (message: string) => out.push({ code: 'EN-7', frame: i, message: `${effect.kind}: ${message}` });
  switch (effect.kind) {
    case 'fly': {
      if (typeof effect.label !== 'string' || effect.label.length === 0) bad('label is empty');
      const from = refExists(frame, effect.from);
      if (from) bad(`from: ${from}`);
      const to = refExists(frame, effect.to);
      if (to) bad(`to: ${to}`);
      break;
    }
    case 'link': {
      if (!['found', 'compare', 'rejected'].includes(effect.state)) bad(`invalid state "${String(effect.state)}"`);
      const from = refExists(frame, effect.from);
      if (from) bad(`from: ${from}`);
      const to = refExists(frame, effect.to);
      if (to) bad(`to: ${to}`);
      break;
    }
    case 'fold': {
      const panel = frame.panels[effect.panel];
      if (!panel) {
        bad(`panel "${effect.panel}" does not exist`);
        break;
      }
      const ids = panelElementIds(panel);
      for (const end of [effect.from, effect.to]) {
        if (!ids.has(end)) bad(`element "${end}" does not exist in panel "${effect.panel}"`);
      }
      break;
    }
    default:
      bad(`unknown effect kind "${String((effect as { kind: unknown }).kind)}"`);
  }
}

/** EN-1, EN-2, EN-3, EN-4, EN-5, EN-7, EN-11 (via schemas), EN-25, FR-23. */
export function checkTrace(frames: Frame[], options: CheckTraceOptions): Violation[] {
  const out: Violation[] = [];
  const compare = options.compareResult ?? deepEqual;
  const max = options.maxFrames ?? MAX_FRAMES;

  if (!Array.isArray(frames) || frames.length === 0) {
    return [{ code: 'EN-1', message: 'trace has no frames' }];
  }
  if (frames.length > max) out.push({ code: 'EN-5', message: `trace has ${frames.length} frames (max ${max})` });

  const first = frames[0] as Frame;
  const lastIndex = frames.length - 1;
  const last = frames[lastIndex] as Frame;
  if (first.step !== 'init') out.push({ code: 'EN-1', frame: 0, message: `first step is "${first.step}", not "init"` });
  if (last.step !== 'return')
    out.push({ code: 'EN-1', frame: lastIndex, message: `last step is "${last.step}", not "return"` });
  if (!('result' in last) || last.result === undefined) {
    out.push({ code: 'EN-1', frame: lastIndex, message: 'final frame has no result' });
  } else if (!compare(last.result, options.expected)) {
    out.push({
      code: 'EN-3',
      frame: lastIndex,
      message: `result ${show(last.result)} ≠ expected ${show(options.expected)}`,
    });
  }

  const declaredIds = Object.keys(options.declaredPanels).sort();
  let keyMoments = 0;

  frames.forEach((frame, i) => {
    if (typeof frame.step !== 'string' || frame.step.length === 0)
      out.push({ code: 'EN-25', frame: i, message: 'step is empty' });
    if (i > 0 && frame.step === 'init') out.push({ code: 'EN-1', frame: i, message: '"init" appears after frame 0' });
    if (i < lastIndex && frame.step === 'return')
      out.push({ code: 'EN-1', frame: i, message: '"return" appears before the final frame' });
    if (i < lastIndex && frame.result !== undefined)
      out.push({ code: 'EN-1', frame: i, message: 'result on a non-final frame' });
    checkNarration(frame.narration, i, out);

    // EN-2: full state of every declared panel, nothing else.
    const panels = frame.panels ?? {};
    const ids = Object.keys(panels).sort();
    for (const id of declaredIds) {
      const state = panels[id];
      if (!state) out.push({ code: 'EN-2', frame: i, message: `panel "${id}" is missing` });
      else if (state.kind !== options.declaredPanels[id]) {
        out.push({
          code: 'EN-2',
          frame: i,
          message: `panel "${id}" has kind "${state.kind}", declared "${options.declaredPanels[id]}"`,
        });
      }
    }
    for (const id of ids) {
      if (!Object.hasOwn(options.declaredPanels, id))
        out.push({ code: 'EN-2', frame: i, message: `panel "${id}" is not declared` });
    }
    checkPanelsValid(panels, i, out);

    // vars: names unique, values JSON.
    const names = new Set<string>();
    for (const entry of frame.vars ?? []) {
      const [name, value] = entry;
      if (names.has(name)) out.push({ code: 'EN-25', frame: i, message: `variable "${name}" listed twice` });
      names.add(name);
      if (!isJson(value)) out.push({ code: 'EN-25', frame: i, message: `variable "${name}" is not JSON` });
    }
    if (frame.result !== undefined && !isJson(frame.result))
      out.push({ code: 'EN-25', frame: i, message: 'result is not JSON' });

    // counter
    const counter = frame.counter;
    if (!counter || typeof counter.label !== 'string' || counter.label.length === 0) {
      out.push({ code: 'EN-25', frame: i, message: 'counter has no label' });
    } else {
      if (!Number.isInteger(counter.value) || counter.value < 0) {
        out.push({ code: 'EN-25', frame: i, message: `counter value ${counter.value} is not a non-negative integer` });
      }
      if (options.counterLabel !== undefined && counter.label !== options.counterLabel) {
        out.push({ code: 'EN-25', frame: i, message: `counter label "${counter.label}" ≠ "${options.counterLabel}"` });
      }
    }

    // key moment
    if (frame.keyMoment !== undefined) {
      const label = frame.keyMoment.label;
      if (typeof label !== 'string' || label.trim().length === 0)
        out.push({ code: 'EN-25', frame: i, message: 'key moment label is empty' });
      else if ([...label].length > MAX_KEY_MOMENT) {
        out.push({
          code: 'EN-25',
          frame: i,
          message: `key moment label "${label}" is ${[...label].length} chars (max ${MAX_KEY_MOMENT})`,
        });
      }
      keyMoments++;
    }

    // compare bars
    if (frame.compare !== undefined) {
      const c = frame.compare;
      if (i !== lastIndex) out.push({ code: 'FR-23', frame: i, message: 'comparison bars on a non-final frame' });
      if (![c.mine, c.optimal].every((n) => Number.isFinite(n) && n >= 0)) {
        out.push({ code: 'FR-23', frame: i, message: 'comparison values must be non-negative numbers' });
      }
      if (!c.mineLabel || !c.optimalLabel)
        out.push({ code: 'FR-23', frame: i, message: 'comparison bar labels are empty' });
    }

    // EN-7
    for (const effect of frame.effects ?? []) checkEffect(frame, effect, i, out);
  });

  if (keyMoments === 0) out.push({ code: 'EN-4', message: 'trace has no key moment' });

  if (options.requireCompare) {
    if (!last.compare) out.push({ code: 'FR-23', frame: lastIndex, message: 'final frame has no comparison bars' });
    const label = last.keyMoment?.label;
    if (!label || !COMPARE_LABEL_RE.test(label)) {
      out.push({
        code: 'FR-23',
        frame: lastIndex,
        message: `final key moment "${label ?? ''}" is not a comparison label`,
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------- explainer

export type CheckExplainerOptions = {
  expected: Json;
  /** The problem has a `watchOut` (then the `watch-out` chapter is required, else forbidden: EC-21). */
  hasWatchOut: boolean;
  /** The example's scenario narration; absent for custom input. */
  scenarioNarration?: Scenario['narration'] | null;
  compareResult?: ResultComparator;
  /** Overrides the registry's `explainer: true` kinds (FR-15). */
  allowedPanelKinds?: readonly string[];
};

/** EN-8 / EN-24. */
export function checkExplainer(frames: ExplainerFrame[], options: CheckExplainerOptions): Violation[] {
  const out: Violation[] = [];
  const compare = options.compareResult ?? deepEqual;
  if (!Array.isArray(frames) || frames.length === 0) return [{ code: 'EN-8', message: 'explainer has no frames' }];
  if (frames.length < EXPLAINER_MIN_FRAMES || frames.length > EXPLAINER_MAX_FRAMES) {
    out.push({
      code: 'EN-8',
      message: `explainer has ${frames.length} frames (need ${EXPLAINER_MIN_FRAMES}–${EXPLAINER_MAX_FRAMES})`,
    });
  }

  const order = (c: string) => (EXPLAINER_CHAPTERS as readonly string[]).indexOf(c);
  let prev = -1;
  const seen = new Set<string>();
  frames.forEach((f, i) => {
    const o = order(f.chapter);
    if (o < 0) out.push({ code: 'EN-8', frame: i, message: `unknown chapter "${String(f.chapter)}"` });
    else if (o < prev) out.push({ code: 'EN-8', frame: i, message: `chapter "${f.chapter}" is out of order` });
    prev = Math.max(prev, o);
    seen.add(f.chapter);
    checkNarration(f.narration, i, out);
    for (const [id, state] of Object.entries(f.panels ?? {})) {
      const allowed = options.allowedPanelKinds
        ? options.allowedPanelKinds.includes(state.kind)
        : isExplainerKind(state.kind);
      if (!allowed)
        out.push({
          code: 'FR-15',
          frame: i,
          message: `panel "${id}" of kind "${state.kind}" is not an input/output panel`,
        });
    }
    checkPanelsValid(f.panels ?? {}, i, out);
    if (f.output !== undefined && !isJson(f.output))
      out.push({ code: 'EN-8', frame: i, message: 'output is not JSON' });
  });

  for (const c of ['input', 'goal', 'answer'] as const) {
    if (!seen.has(c)) out.push({ code: 'EN-8', message: `chapter "${c}" is missing` });
  }
  if (options.hasWatchOut && !seen.has('watch-out'))
    out.push({ code: 'EN-8', message: 'chapter "watch-out" is missing' });
  if (!options.hasWatchOut && seen.has('watch-out'))
    out.push({ code: 'EC-21', message: '"watch-out" chapter without a watchOut' });

  let lastAnswer = -1;
  frames.forEach((f, i) => {
    if (f.chapter === 'answer') lastAnswer = i;
  });
  if (lastAnswer >= 0) {
    const f = frames[lastAnswer] as ExplainerFrame;
    if (f.output === undefined)
      out.push({ code: 'EN-8', frame: lastAnswer, message: 'final answer frame has no output' });
    else if (!compare(f.output, options.expected)) {
      out.push({
        code: 'EN-8',
        frame: lastAnswer,
        message: `output ${show(f.output)} ≠ expected ${show(options.expected)}`,
      });
    }
  }

  const sn = options.scenarioNarration;
  if (sn) {
    const narr = (chapter: string) => frames.filter((f) => f.chapter === chapter).map((f) => f.narration);
    if (!narr('goal').includes(sn.goal))
      out.push({ code: 'EN-8', message: 'no goal frame uses the scenario goal narration' });
    if (lastAnswer >= 0 && frames[lastAnswer]?.narration !== sn.answer) {
      out.push({
        code: 'EN-8',
        frame: lastAnswer,
        message: 'final answer frame does not use the scenario answer narration',
      });
    }
    if (options.hasWatchOut && sn.watchOut && !narr('watch-out').includes(sn.watchOut)) {
      out.push({ code: 'EN-8', message: 'no watch-out frame uses the scenario watch-out narration' });
    }
  }
  return out;
}

// ---------------------------------------------------------------- step keys

export type EmittedSteps = Iterable<string> | { all: Iterable<string>; examples: Iterable<string> };

/**
 * EN-13: every key a tracer emits (examples + random inputs) exists in all three languages.
 * EN-14: every key in code is emitted on at least one example; `init` and `return` exist in every language.
 * `snippetStepKeysByLanguage` holds the keys outside helper/definition regions (`parseSnippet().stepKeys`).
 */
export function checkStepKeys(
  emitted: EmittedSteps,
  snippetStepKeysByLanguage: Partial<Record<Language, Iterable<string>>>,
): Violation[] {
  const out: Violation[] = [];
  const isSplit = typeof emitted === 'object' && emitted !== null && 'all' in emitted && 'examples' in emitted;
  const all = new Set(isSplit ? emitted.all : (emitted as Iterable<string>));
  const onExamples = new Set(isSplit ? emitted.examples : all);
  for (const k of onExamples) all.add(k);

  const byLang = new Map<Language, Set<string>>();
  for (const lang of LANGUAGES) {
    const keys = snippetStepKeysByLanguage[lang];
    if (!keys) {
      out.push({ code: 'EN-13', message: `no ${lang} snippet` });
      continue;
    }
    byLang.set(lang, new Set(keys));
  }
  for (const [lang, keys] of byLang) {
    for (const k of ['init', 'return']) {
      if (!keys.has(k)) out.push({ code: 'EN-14', message: `${lang}: step "${k}" has no marker` });
    }
    for (const k of all) {
      if (!keys.has(k)) out.push({ code: 'EN-13', message: `${lang}: emitted step "${k}" has no marker` });
    }
    for (const k of keys) {
      if (!onExamples.has(k))
        out.push({ code: 'EN-14', message: `${lang}: step "${k}" is never emitted on an example` });
    }
  }
  return out;
}

// ---------------------------------------------------------------- variable names

const IDENT_RE = /[A-Za-z_$][A-Za-z0-9_$]*/g;

function collectPointerNames(value: unknown, into: Set<string>): void {
  if (Array.isArray(value)) {
    for (const v of value) collectPointerNames(v, into);
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [k, v] of Object.entries(value)) {
    if ((k === 'pointers' || k === 'tags') && Array.isArray(v)) {
      for (const p of v) {
        if (p && typeof p === 'object' && typeof (p as { name?: unknown }).name === 'string')
          into.add((p as { name: string }).name);
      }
    }
    collectPointerNames(v, into);
  }
}

/** Variable names (Variables panel) and pointer tag names (`pointers` / `tags` lists in any panel) of a trace. */
export function collectVarNames(frames: Frame[]): { vars: Set<string>; pointers: Set<string> } {
  const vars = new Set<string>();
  const pointers = new Set<string>();
  for (const f of frames) {
    for (const [name] of f.vars ?? []) vars.add(name);
    collectPointerNames(f.panels, pointers);
  }
  return { vars, pointers };
}

/**
 * EN-15: names in pointer tags and Variables exist with identical spelling in all three code files. A name may be an
 * expression (`nums[i] + nums[j]`): each identifier in it must appear as a whole word in the code (markers removed).
 */
export function checkVarNames(
  frames: Frame[] | Frame[][],
  codeByLanguage: Partial<Record<Language, string>>,
): Violation[] {
  const out: Violation[] = [];
  const list: Frame[] = (frames as unknown[]).flatMap((f) => (Array.isArray(f) ? (f as Frame[]) : [f as Frame]));
  const { vars, pointers } = collectVarNames(list);
  const names = [...new Set([...vars, ...pointers])];

  for (const lang of LANGUAGES) {
    const source = codeByLanguage[lang];
    if (source === undefined) {
      out.push({ code: 'EN-15', message: `no ${lang} code` });
      continue;
    }
    // Only real code counts: a name that appears only in a comment or a string literal is not in the code.
    const code = codeOnly(parseSnippet(source, lang).code, lang);
    const words = new Set(code.match(IDENT_RE) ?? []);
    for (const name of names) {
      const ids = name.match(IDENT_RE) ?? [];
      if (ids.length === 0) {
        out.push({ code: 'EN-15', message: `${lang}: "${name}" has no identifier` });
        continue;
      }
      const missing = ids.filter((id) => !words.has(id));
      if (missing.length > 0) {
        const what = pointers.has(name) ? 'pointer' : 'variable';
        out.push({
          code: 'EN-15',
          message: `${lang}: ${what} "${name}" — ${missing.map((m) => `"${m}"`).join(', ')} not in code`,
        });
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- signatures

export type ApproachSignature = {
  key?: string;
  /** Panel kinds, as a list or as the approach's panel id → kind map. */
  panelKinds: readonly string[] | Record<string, string>;
  /** Motions used (fly, link, fold, swap, fill, move, …). */
  effectKinds: readonly string[];
  counterLabel: string;
};

function kindSet(p: ApproachSignature['panelKinds']): Set<string> {
  return new Set(Array.isArray(p) ? p : Object.values(p as Record<string, string>));
}

function sameSet(a: Set<string>, b: Set<string>): boolean {
  return a.size === b.size && [...a].every((x) => b.has(x));
}

/** EN-26 / VS-41: two approaches of one problem differ in at least two of panel set, motions, counter. */
export function checkSignatures(approaches: readonly ApproachSignature[]): Violation[] {
  const out: Violation[] = [];
  for (let i = 0; i < approaches.length; i++) {
    for (let j = i + 1; j < approaches.length; j++) {
      const a = approaches[i] as ApproachSignature;
      const b = approaches[j] as ApproachSignature;
      const same: string[] = [];
      if (sameSet(kindSet(a.panelKinds), kindSet(b.panelKinds))) same.push('panel set');
      if (sameSet(new Set(a.effectKinds), new Set(b.effectKinds))) same.push('motions');
      if (a.counterLabel === b.counterLabel) same.push('counter');
      if (same.length > 1) {
        out.push({
          code: 'VS-41',
          message: `approaches "${a.key ?? i}" and "${b.key ?? j}" share ${same.join(' and ')}: a re-skin, not a new signature`,
        });
      }
    }
  }
  return out;
}

/** Engine effect kinds (`fly`/`link`/`fold`) actually played by a set of traces. */
export function observedEffectKinds(traces: Iterable<Frame[]>): Set<string> {
  const seen = new Set<string>();
  for (const frames of traces) for (const f of frames) for (const e of f.effects ?? []) seen.add(e.kind);
  return seen;
}
