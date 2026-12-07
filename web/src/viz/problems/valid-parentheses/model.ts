/** Valid Parentheses input and the small helpers its explainer and tracers share. */
import type { StackItem, StackViewState } from '../../engine/schemas/stack';
import type { StringCell, StringViewState } from '../../engine/schemas/string';
import type { ProblemInput, VisualState } from '../../engine/types';

export const OPENERS = '([{';
/** Closer → the opener it closes. */
export const PAIRS: Readonly<Record<string, string>> = { ')': '(', ']': '[', '}': '{' };

export function asParens(input: ProblemInput): string {
  return typeof input.s === 'string' ? input.s : '';
}

export const isOpener = (ch: string): boolean => OPENERS.includes(ch);

/** `"([]{})"`, as the Variables panel shows a string. */
export const quote = (s: string): string => `"${s}"`;

/** `["(", "["]`, as the Variables panel shows the stack. */
export const listText = (items: readonly string[]): string => `[${items.map(quote).join(', ')}]`;

export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export type Char = { id: string; value: string };

/** The characters of `s` with stable ids (their position in the input). */
export const charsOf = (s: string): Char[] => [...s].map((value, k) => ({ id: String(k), value }));

export type StringExtras = Partial<Pick<StringViewState, 'pointers' | 'ranges' | 'arcs'>>;

/** A StringView state for `chars`; `state(k)` gives each cell's state, `exit(k)` marks cells collapsing out. */
export function stringPanel(
  chars: readonly Char[],
  state: (k: number) => VisualState,
  extras: StringExtras = {},
  exit: (k: number) => boolean = () => false,
): StringViewState {
  return {
    kind: 'string',
    cells: chars.map((c, k): StringCell =>
      exit(k)
        ? { value: c.value, id: c.id, state: state(k), exit: true }
        : { value: c.value, id: c.id, state: state(k) },
    ),
    pointers: extras.pointers ?? [],
    ranges: extras.ranges ?? [],
    arcs: extras.arcs ?? [],
  };
}

export function stackPanel(items: readonly StackItem[]): StackViewState {
  return { kind: 'stack', items: items.map((item) => ({ ...item })) };
}

/** What makes `s` balanced or not, found by reading it once (shared by the explainer and the result card). */
export type Analysis = {
  /** Matched pairs [opener, closer], in the order their closers appear. */
  pairs: Array<[number, number]>;
  broken:
    | null
    | { kind: 'mismatch'; open: number; close: number }
    | { kind: 'stray'; close: number }
    | { kind: 'unclosed'; opens: number[] };
};

export function analyze(s: string): Analysis {
  const open: number[] = [];
  const pairs: Array<[number, number]> = [];
  for (let j = 0; j < s.length; j++) {
    const ch = s[j] as string;
    if (isOpener(ch)) {
      open.push(j);
      continue;
    }
    const k = open.at(-1);
    if (k === undefined) return { pairs, broken: { kind: 'stray', close: j } };
    if (s[k] !== PAIRS[ch]) return { pairs, broken: { kind: 'mismatch', open: k, close: j } };
    open.pop();
    pairs.push([k, j]);
  }
  return { pairs, broken: open.length > 0 ? { kind: 'unclosed', opens: open } : null };
}

/** "( at 0 and ( at 1", "( at 0, [ at 1 and { at 2" (at most 3, then "…"). */
export function listAt(s: string, at: readonly number[]): string {
  const parts = at.slice(0, 3).map((k) => `${s[k]} at ${k}`);
  if (at.length > 3) return `${parts.join(', ')} and ${at.length - 3} more`;
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : (parts[0] ?? '');
}
