/**
 * Longest Common Subsequence · two rows. Signature "only two rows alive" (§9 P11, VS-41, VS-43): the `dp` panel holds
 * just `prev` and `curr`. Each `curr` cell `fill`s from prev's diagonal / above and its own left neighbour; after the
 * row, `curr` slides up into `prev` (`move`, the row keeps its key) and the old row leaves (`exit`). Counter: cells
 * kept in memory. Ends on "Same answer, less memory" comparing peak cells with the full table (D-025).
 */
import type { DPArrow, DPRow } from '../../engine/schemas/dp';
import type { Frame, Tracer, VisualState } from '../../engine/types';
import { asLcs, cellId, ch, plural, stringsPanel, tablePanel, tableRow } from './model';

export const TWO_ROW_COUNTER = 'cells kept in memory';

/** Peak cells the two-row approach keeps vs the full table's (m + 1) × (n + 1) (the comparison bars). */
export function memoryCells(m: number, n: number): { twoRows: number; table: number } {
  return { twoRows: (m > 0 ? 2 : 1) * (n + 1), table: (m + 1) * (n + 1) };
}

export const traceTwoRow: Tracer = (input) => {
  const { text1, text2 } = asLcs(input);
  const m = text1.length;
  const n = text2.length;
  const frames: Frame[] = [];
  let prev: number[] = new Array<number>(n + 1).fill(0);
  let prevKey = 'row-0';
  let curr: Array<number | null> = [];
  let kept = n + 1;
  let firstRoll = true;

  const push = (f: Omit<Frame, 'counter'>) => frames.push({ ...f, counter: { label: TWO_ROW_COUNTER, value: kept } });
  const prevRow = (state: (j: number) => VisualState): DPRow =>
    tableRow(n, (j) => prev[j] ?? 0, state, 'prev', prevKey);
  const currRow = (i: number, state: (j: number) => VisualState): DPRow =>
    tableRow(n, (j) => curr[j] ?? null, state, 'curr', `row-${i}`);
  const vars = (extra: Frame['vars'] = []): Frame['vars'] => [['m', m], ['n', n], ...extra];

  push({
    step: 'init',
    narration: `prev starts as row 0: ${plural(n + 1, 'zero', 'zeros')}. Only prev and the row being filled are ever kept.`,
    panels: { strings: stringsPanel(text1, text2), dp: tablePanel([prevRow(() => 'done')], text2) },
    vars: vars(),
  });

  for (let i = 1; i <= m; i++) {
    const a = text1[i - 1]!;
    const topPointers = [{ name: 'i - 1', index: i - 1, primary: true }];
    curr = Array.from({ length: n + 1 }, (_, j) => (j === 0 ? 0 : null));
    kept = 2 * (n + 1);
    push({
      step: 'loop',
      narration: `Row ${i} for ${ch(a)}: a fresh curr row below prev, which holds row ${i - 1}.`,
      panels: {
        strings: stringsPanel(text1, text2, { top: (k) => (k === i - 1 ? 'active' : 'default'), topPointers }),
        dp: tablePanel([prevRow(() => 'default'), currRow(i, (j) => (j === 0 ? 'done' : 'new'))], text2),
      },
      vars: vars([['i', i]]),
    });
    for (let j = 1; j <= n; j++) {
      const b = text2[j - 1]!;
      const match = a === b;
      const up = prev[j]!;
      const left = curr[j - 1]!;
      const v = match ? prev[j - 1]! + 1 : Math.max(up, left);
      curr[j] = v;
      const deps = match ? [cellId(0, j - 1)] : [cellId(0, j), cellId(1, j - 1)];
      const arrows: DPArrow[] = match
        ? [{ from: cellId(0, j - 1), to: cellId(1, j), state: 'found' }]
        : [
            { from: cellId(0, j), to: cellId(1, j), state: up >= left ? 'found' : 'compare' },
            { from: cellId(1, j - 1), to: cellId(1, j), state: up >= left ? 'compare' : 'found' },
          ];
      const pair: VisualState = match ? 'active' : 'compare';
      const st =
        (r: number) =>
        (c: number): VisualState =>
          r === 1 && c === j ? 'active' : deps.includes(cellId(r, c)) ? 'compare' : 'default';
      push({
        step: match ? 'match' : 'skip',
        narration: match
          ? `${ch(a)} = ${ch(b)}: curr[${j}] = prev[${j - 1}] + 1 = ${v}.`
          : `${ch(a)} ≠ ${ch(b)}: curr[${j}] = max(prev[${j}] ${up}, curr[${j - 1}] ${left}) = ${v}.`,
        panels: {
          strings: stringsPanel(text1, text2, {
            top: (k) => (k === i - 1 ? pair : 'default'),
            bottom: (k) => (k === j - 1 ? pair : 'default'),
            topPointers,
            bottomPointers: [{ name: 'j - 1', index: j - 1 }],
            links: [{ from: i - 1, to: j - 1, state: 'compare' }],
          }),
          dp: tablePanel([prevRow(st(0)), currRow(i, st(1))], text2, {
            arrows,
            tags: [{ name: 'j', col: j, row: 1, primary: true }],
          }),
        },
        vars: vars([
          ['i', i],
          ['j', j],
          ['text1[i - 1]', a],
          ['text2[j - 1]', b],
          ['curr[j]', v],
        ]),
      });
    }
    prev = curr.map((x) => x ?? 0);
    prevKey = `row-${i}`;
    kept = n + 1;
    push({
      step: 'roll',
      narration: `prev = curr: row ${i} slides up and row ${i - 1} is dropped. Never more than two rows.`,
      panels: { strings: stringsPanel(text1, text2), dp: tablePanel([prevRow(() => 'default')], text2) },
      vars: vars([['i', i]]),
      ...(firstRoll ? { keyMoment: { label: 'Rows roll' } } : {}),
    });
    firstRoll = false;
  }

  const answer = prev[n]!;
  const mem = memoryCells(m, n);
  const label = mem.twoRows < mem.table ? 'Same answer, less memory' : 'Same answer, same memory';
  push({
    step: 'return',
    narration: `Return prev[${n}] = ${answer}. At most ${plural(mem.twoRows, 'cell was', 'cells were')} kept; the full table has ${mem.table}.`,
    panels: {
      strings: stringsPanel(text1, text2),
      dp: tablePanel([prevRow((j) => (j === n ? 'found' : 'done'))], text2),
    },
    vars: vars(),
    keyMoment: { label },
    compare: {
      mine: mem.twoRows,
      optimal: mem.table,
      mineLabel: `Two rows · ${plural(mem.twoRows, 'cell', 'cells')}`,
      optimalLabel: `2-D table · ${plural(mem.table, 'cell', 'cells')}`,
    },
    result: answer,
  });
  return frames;
};
