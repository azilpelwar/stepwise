/** Longest Common Subsequence input and the helpers its explainer and tracers share. */
import type { DPArrow, DPCell, DPPath, DPRow, DPTag } from '../../engine/schemas/dp';
import type { StringPointer as Pointer } from '../../engine/schemas/string';
import type { ProblemInput, VisualState } from '../../engine/types';
import type { LcsLink, LcsStringsState, LcsTableState } from './schemas';

export type LcsInput = { text1: string; text2: string };

export function asLcs(input: ProblemInput): LcsInput {
  return {
    text1: typeof input.text1 === 'string' ? input.text1 : '',
    text2: typeof input.text2 === 'string' ? input.text2 : '',
  };
}

export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** `'f'`, as narration quotes one character. */
export const ch = (c: string | undefined): string => `'${c ?? ''}'`;

/** The full (m + 1) × (n + 1) table of the 2-D approach: dp[i][j] = answer for text1[:i] and text2[:j]. */
export function lcsTable(text1: string, text2: string): number[][] {
  const m = text1.length;
  const n = text2.length;
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i]![j] = text1[i - 1] === text2[j - 1] ? dp[i - 1]![j - 1]! + 1 : Math.max(dp[i - 1]![j]!, dp[i]![j - 1]!);
    }
  }
  return dp;
}

export type WalkStep = { i: number; j: number; move: 'match' | 'up' | 'left' };

/** The walk back from the corner, exactly as the code does it (ties go up). Each step is taken from cell (i, j). */
export function walkBack(text1: string, text2: string, dp: number[][]): WalkStep[] {
  const steps: WalkStep[] = [];
  let i = text1.length;
  let j = text2.length;
  while (i > 0 && j > 0) {
    if (text1[i - 1] === text2[j - 1]) {
      steps.push({ i, j, move: 'match' });
      i--;
      j--;
    } else if (dp[i - 1]![j]! >= dp[i]![j - 1]!) {
      steps.push({ i, j, move: 'up' });
      i--;
    } else {
      steps.push({ i, j, move: 'left' });
      j--;
    }
  }
  return steps;
}

/** Character pairs [text1 index, text2 index] of the walk back's answer, left to right. */
export function matchedPairs(text1: string, text2: string): Array<[number, number]> {
  return walkBack(text1, text2, lcsTable(text1, text2))
    .filter((s) => s.move === 'match')
    .map((s): [number, number] => [s.i - 1, s.j - 1])
    .reverse();
}

/**
 * Two equal-character pairs that cross (a before b in text1, but after it in text2), preferring a pair whose first
 * line is part of the answer; null when the strings have none.
 */
export function crossingPairs(
  text1: string,
  text2: string,
  answer: ReadonlyArray<[number, number]>,
): [[number, number], [number, number]] | null {
  const all: Array<[number, number]> = [];
  for (let a = 0; a < text1.length; a++)
    for (let b = 0; b < text2.length; b++) if (text1[a] === text2[b]) all.push([a, b]);
  const inAnswer = (p: [number, number]) => answer.some(([a, b]) => a === p[0] && b === p[1]);
  let fallback: [[number, number], [number, number]] | null = null;
  for (const p of all) {
    for (const q of all) {
      if (p[0] < q[0] && p[1] > q[1]) {
        if (inAnswer(p) || inAnswer(q)) return [p, q];
        fallback ??= [p, q];
      }
    }
  }
  return fallback;
}

// ---------------------------------------------------------------- panels

export type StringsOptions = {
  top?: (k: number) => VisualState;
  bottom?: (k: number) => VisualState;
  topPointers?: Pointer[];
  bottomPointers?: Pointer[];
  links?: LcsLink[];
  topLabel?: string;
  bottomLabel?: string;
};

/** The `strings` panel: text1 above text2, lines between paired characters. */
export function stringsPanel(text1: string, text2: string, o: StringsOptions = {}): LcsStringsState {
  const row = (
    s: string,
    state: ((k: number) => VisualState) | undefined,
    pointers: Pointer[] | undefined,
    label: string | undefined,
  ) => ({
    ...(label ? { label } : {}),
    cells: [...s].map((value, k) => ({ value, state: state ? state(k) : ('default' as VisualState) })),
    pointers: pointers ?? [],
  });
  return {
    kind: 'lcs-strings',
    top: row(text1, o.top, o.topPointers, o.topLabel ?? 'text1'),
    bottom: row(text2, o.bottom, o.bottomPointers, o.bottomLabel ?? 'text2'),
    links: o.links ?? [],
  };
}

export type TableExtras = { arrows?: DPArrow[]; paths?: DPPath[]; tags?: DPTag[] };

/** Column header labels: the empty prefix, then text2's characters. */
export const colLabels = (text2: string): string[] => ['', ...text2];

export function tablePanel(rows: DPRow[], text2: string, extras: TableExtras = {}): LcsTableState {
  return {
    kind: 'lcs-table',
    mode: 'table',
    rows,
    colLabels: colLabels(text2),
    arrows: extras.arrows ?? [],
    paths: extras.paths ?? [],
    tags: extras.tags ?? [],
  };
}

/** One table row of n + 1 cells. */
export function tableRow(
  n: number,
  value: (j: number) => number | null,
  state: (j: number) => VisualState,
  label?: string,
  key?: string,
): DPRow {
  const cells: DPCell[] = Array.from({ length: n + 1 }, (_, j) => ({ value: value(j), state: state(j) }));
  return { ...(key ? { key } : {}), ...(label ? { label } : {}), cells };
}

export const cellId = (r: number, c: number): string => `${r},${c}`;
