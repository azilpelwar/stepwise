/**
 * Longest Common Subsequence · 2-D table (default). Signature "fill the table, then walk back" (§9 P11, VS-42):
 * panels `strings` (text1 above text2) and `dp` (the (m + 1) × (n + 1) table). Each cell `fill`s after its
 * dependency arrows draw: the diagonal on a match, else up and left with the larger one highlighted. Then the walk
 * back from the corner lights the path, and each match turns `found` in the table and in both strings, joined by a
 * line (`connect`). Counter: cells filled.
 */
import type { DPArrow, DPRow } from '../../engine/schemas/dp';
import type { Frame, Tracer, VisualState } from '../../engine/types';
import {
  asLcs,
  cellId,
  ch,
  lcsTable,
  plural,
  stringsPanel,
  tablePanel,
  tableRow,
  walkBack,
  type StringsOptions,
  type TableExtras,
} from './model';
import type { LcsLink } from './schemas';

export const DP_TABLE_COUNTER = 'cells filled';

export const traceDpTable: Tracer = (input) => {
  const { text1, text2 } = asLcs(input);
  const m = text1.length;
  const n = text2.length;
  const full = lcsTable(text1, text2);
  const dp: Array<Array<number | null>> = Array.from({ length: m + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => (i === 0 || j === 0 ? 0 : null)),
  );
  const frames: Frame[] = [];
  let filled = 0;
  let firstMatch = true;

  const push = (f: Omit<Frame, 'counter'>) =>
    frames.push({ ...f, counter: { label: DP_TABLE_COUNTER, value: filled } });
  const edge = (i: number, j: number) => i === 0 || j === 0;
  const rows = (state: (i: number, j: number) => VisualState): DPRow[] =>
    Array.from({ length: m + 1 }, (_, i) =>
      tableRow(
        n,
        (j) => dp[i]![j] ?? null,
        (j) => state(i, j),
        i === 0 ? undefined : text1[i - 1],
      ),
    );
  const table = (state: (i: number, j: number) => VisualState, extras: TableExtras = {}) =>
    tablePanel(rows(state), text2, extras);
  const base = (i: number, j: number): VisualState => (edge(i, j) ? 'done' : 'default');
  const strings = (o: StringsOptions = {}) => stringsPanel(text1, text2, o);

  push({
    step: 'init',
    narration:
      m > 0 && n > 0
        ? `A ${m + 1} × ${n + 1} table: dp[i][j] answers for the first i and j characters. Row 0 and column 0 stay 0.`
        : 'One string is empty, so the table is only its row 0 / column 0 of zeros.',
    panels: { strings: strings(), dp: table(base) },
    vars: [
      ['m', m],
      ['n', n],
    ],
  });

  for (let i = 1; i <= m; i++) {
    const a = text1[i - 1]!;
    const topPointers = [{ name: 'i - 1', index: i - 1, primary: true }];
    push({
      step: 'loop',
      narration:
        n > 0
          ? `Row ${i}: compare ${ch(a)} with each character of text2, left to right.`
          : `Row ${i}: text2 is empty, so there is nothing to compare ${ch(a)} with.`,
      panels: {
        strings: strings({ top: (k) => (k === i - 1 ? 'active' : 'default'), topPointers }),
        dp: table((r, c) => (r === i && c > 0 ? 'range' : base(r, c))),
      },
      vars: [
        ['m', m],
        ['n', n],
        ['i', i],
      ],
    });
    for (let j = 1; j <= n; j++) {
      const b = text2[j - 1]!;
      const match = a === b;
      const up = full[i - 1]![j]!;
      const left = full[i]![j - 1]!;
      const v = full[i]![j]!;
      dp[i]![j] = v;
      filled++;
      const deps = match ? [cellId(i - 1, j - 1)] : [cellId(i - 1, j), cellId(i, j - 1)];
      const arrows: DPArrow[] = match
        ? [{ from: cellId(i - 1, j - 1), to: cellId(i, j), state: 'found' }]
        : [
            { from: cellId(i - 1, j), to: cellId(i, j), state: up >= left ? 'found' : 'compare' },
            { from: cellId(i, j - 1), to: cellId(i, j), state: up >= left ? 'compare' : 'found' },
          ];
      const pair: VisualState = match ? 'active' : 'compare';
      const link: LcsLink = { from: i - 1, to: j - 1, state: 'compare' };
      push({
        step: match ? 'match' : 'skip',
        narration: match
          ? `${ch(a)} = ${ch(b)}: one more shared character. dp[${i}][${j}] = dp[${i - 1}][${j - 1}] + 1 = ${v}.`
          : `${ch(a)} ≠ ${ch(b)}: drop one of them. dp[${i}][${j}] = max(up ${up}, left ${left}) = ${v}.`,
        panels: {
          strings: strings({
            top: (k) => (k === i - 1 ? pair : 'default'),
            bottom: (k) => (k === j - 1 ? pair : 'default'),
            topPointers,
            bottomPointers: [{ name: 'j - 1', index: j - 1 }],
            links: [link],
          }),
          dp: table((r, c) => (r === i && c === j ? 'active' : deps.includes(cellId(r, c)) ? 'compare' : base(r, c)), {
            arrows,
            tags: [{ name: 'j', col: j, primary: true }],
          }),
        },
        vars: [
          ['m', m],
          ['n', n],
          ['i', i],
          ['j', j],
          ['text1[i - 1]', a],
          ['text2[j - 1]', b],
          ['dp[i][j]', v],
        ],
        ...(match && firstMatch ? { keyMoment: { label: 'Match: diagonal + 1' } } : {}),
      });
      if (match) firstMatch = false;
    }
  }

  // Walk back from the corner (the code's backtrack loop).
  const answer = full[m]![n]!;
  const walk = walkBack(text1, text2, full);
  const common: string[] = [];
  const path: string[] = [cellId(m, n)];
  const matchedCells = new Set<string>();
  const pairs: Array<[number, number]> = [];
  const found = (o: StringsOptions = {}) =>
    strings({
      top: (k) => (pairs.some(([p]) => p === k) ? 'found' : (o.top?.(k) ?? 'default')),
      bottom: (k) => (pairs.some(([, q]) => q === k) ? 'found' : (o.bottom?.(k) ?? 'default')),
      topPointers: o.topPointers,
      bottomPointers: o.bottomPointers,
      links: [...pairs.map(([p, q]): LcsLink => ({ from: p, to: q, state: 'found' })), ...(o.links ?? [])],
    });
  const walked =
    (current: string) =>
    (r: number, c: number): VisualState => {
      const id = cellId(r, c);
      if (matchedCells.has(id)) return 'found';
      if (id === current) return 'active';
      if (path.includes(id)) return 'done';
      return base(r, c);
    };
  const paths = () => (path.length > 1 ? [{ cells: [...path], state: 'found' as const }] : []);

  push({
    step: 'backtrack',
    narration:
      m > 0 && n > 0
        ? `dp[${m}][${n}] = ${answer} answers for the whole strings. Walk back from this corner to find the characters.`
        : `dp[${m}][${n}] = 0: with an empty string nothing can be shared.`,
    panels: { strings: strings(), dp: table(walked(cellId(m, n)), { paths: paths() }) },
    vars: [
      ['m', m],
      ['n', n],
      ['i', m],
      ['j', n],
      ['common', []],
    ],
    keyMoment: { label: 'Answer in the corner' },
  });

  for (const s of walk) {
    const a = text1[s.i - 1]!;
    const b = text2[s.j - 1]!;
    const next =
      s.move === 'match' ? cellId(s.i - 1, s.j - 1) : s.move === 'up' ? cellId(s.i - 1, s.j) : cellId(s.i, s.j - 1);
    if (s.move === 'match') {
      common.push(a);
      matchedCells.add(cellId(s.i, s.j));
      pairs.push([s.i - 1, s.j - 1]);
    }
    path.push(next);
    const pointers = {
      topPointers: [{ name: 'i - 1', index: s.i - 1, primary: true }],
      bottomPointers: [{ name: 'j - 1', index: s.j - 1 }],
    };
    const v = full[s.i]![s.j]!;
    push({
      step: 'backtrack',
      narration:
        s.move === 'match'
          ? `${ch(a)} = ${ch(b)}: part of the answer, so common gets ${ch(a)}. Step diagonally.`
          : s.move === 'up'
            ? `${ch(a)} ≠ ${ch(b)}: the ${v} came from above, so drop ${ch(a)} and step up.`
            : `${ch(a)} ≠ ${ch(b)}: the ${v} came from the left, so drop ${ch(b)} and step left.`,
      panels: {
        strings:
          s.move === 'match'
            ? found(pointers)
            : found({
                ...pointers,
                top: (k) => (k === s.i - 1 ? 'compare' : 'default'),
                bottom: (k) => (k === s.j - 1 ? 'compare' : 'default'),
                links: [{ from: s.i - 1, to: s.j - 1, state: 'rejected' }],
              }),
        dp: table(walked(next), { paths: paths() }),
      },
      vars: [
        ['m', m],
        ['n', n],
        ['i', s.i],
        ['j', s.j],
        ['text1[i - 1]', a],
        ['text2[j - 1]', b],
        ['common', [...common]],
      ],
    });
  }

  const word = [...common].reverse().join(', ');
  push({
    step: 'return',
    narration:
      common.length > 0
        ? `Return ${common.length}: ${word} appear in both, in order. ${plural(filled, 'cell', 'cells')} filled.`
        : `Nothing is shared: return 0. ${plural(filled, 'cell', 'cells')} filled.`,
    panels: {
      strings: found(),
      dp: table(
        (r, c) =>
          matchedCells.has(cellId(r, c)) || (r === m && c === n)
            ? 'found'
            : path.includes(cellId(r, c))
              ? 'done'
              : base(r, c),
        {
          paths: paths(),
        },
      ),
    },
    vars: [
      ['m', m],
      ['n', n],
      ['common', [...common]],
    ],
    result: common.length,
  });
  return frames;
};
