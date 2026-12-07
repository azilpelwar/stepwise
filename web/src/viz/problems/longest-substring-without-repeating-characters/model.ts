/** Longest Substring Without Repeating Characters: input helpers shared by the explainer, the tracers and the page. */
import type { HashMapRow, HashMapViewState } from '../../engine/schemas/hashmap';
import type { StringCell, StringViewState } from '../../engine/schemas/string';
import type { Json, ProblemInput, Scenario, VisualState } from '../../engine/types';
import { namesFor } from '../scenarioNames';

/** What both tracers count (§9 P04): every move of `right` and every move (step or jump) of `left`. */
export const POINTER_MOVES = 'pointer moves';

export function asText(input: ProblemInput): string {
  return typeof input.s === 'string' ? input.s : '';
}

/** `"abc"`, as the Variables panel shows a string. */
export const quote = (s: string): string => `"${s}"`;

export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** Scenario names of the characters of `s` (undefined for custom input, EN-10). */
export function textNames(names: Scenario['names'] | undefined, s: string): Array<string | undefined> {
  return namesFor(names, 's', [...s]);
}

/** `"b"`, or `"b" (Blue)` when the character has a scenario name. */
export function charLabel(s: string, k: number, names: ReadonlyArray<string | undefined>): string {
  const name = names[k];
  return name ? `${quote(s[k] ?? '')} (${name})` : quote(s[k] ?? '');
}

export type Span = { from: number; to: number };

/** The leftmost longest run of `s` with no repeated character, found by checking every start (no shared code with
 * the tracers); null for the empty string. */
export function longestRun(s: string): Span | null {
  let best: Span | null = null;
  for (let from = 0; from < s.length; from++) {
    let to = from;
    while (to + 1 < s.length && !s.slice(from, to + 1).includes(s[to + 1]!)) to++;
    if (!best || to - from > best.to - best.from) best = { from, to };
  }
  return best;
}

/** First index of each distinct character, in order: the longest pick of distinct characters when skipping were
 * allowed (the explainer's watch-out). */
export function firstOccurrences(s: string): number[] {
  const seen = new Set<string>();
  const at: number[] = [];
  [...s].forEach((c, k) => {
    if (!seen.has(c)) at.push(k);
    seen.add(c);
  });
  return at;
}

export type StringExtras = Partial<Pick<StringViewState, 'pointers' | 'ranges' | 'arcs'>>;

/** A StringView state for `s` (cell ids are positions); `state(k)` gives each cell's state. */
export function textPanel(
  s: string,
  names: ReadonlyArray<string | undefined>,
  state: (k: number) => VisualState,
  extras: StringExtras = {},
  idPrefix = '',
): StringViewState {
  return {
    kind: 'string',
    cells: [...s].map((value, k): StringCell => {
      const name = names[k];
      const cell: StringCell = { value, state: state(k) };
      if (idPrefix) cell.id = `${idPrefix}${k}`;
      if (name) cell.name = name;
      return cell;
    }),
    pointers: extras.pointers ?? [],
    ranges: extras.ranges ?? [],
    arcs: extras.arcs ?? [],
  };
}

export function mapPanel(
  rows: HashMapRow[],
  extras: Partial<Pick<HashMapViewState, 'miss' | 'columns'>> = {},
): HashMapViewState {
  return { kind: 'hashmap', rows, ...extras };
}

/** `{"a", "b"}`, as the Variables panel shows a set. */
export const setText = (items: Iterable<string>): string => `{${[...items].map(quote).join(', ')}}`;

/** `{"a": 0, "b": 2}`, as the Variables panel shows a map. */
export const mapText = (entries: Iterable<[string, number]>): string =>
  `{${[...entries].map(([k, v]) => `${quote(k)}: ${v}`).join(', ')}}`;

/** Lines beside the result: where the longest run is. */
export function runDetails(s: string, result: Json, names?: Scenario['names']): string[] {
  const run = longestRun(s);
  if (!run) return ['empty string: no run at all'];
  if (typeof result !== 'number' || run.to - run.from + 1 !== result) return [];
  const named = textNames(names, s);
  const where = run.from === run.to ? `index ${run.from}` : `index ${run.from} to ${run.to}`;
  const text = `${where} → ${quote(s.slice(run.from, run.to + 1))}`;
  const first = named[run.from];
  const last = named[run.to];
  if (!first || !last) return [text];
  return [run.from === run.to ? `${text} · ${first}` : `${text} · ${first} to ${last}`];
}
