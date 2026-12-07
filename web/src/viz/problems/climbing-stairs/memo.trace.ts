/**
 * Climbing Stairs · memo. Signature "the tree gets pruned" (§9 P10): panels `calls` (RecursionTreeView) and `memo`
 * (DPTableView, one row). The same call tree, but a repeated call becomes a small "memo" stub: its answer `fly`s
 * from the memo row; each first answer `fill`s its memo cell. Ends on "Same answer, more work" (FR-23).
 */
import type { DPTableViewState } from '../../engine/schemas/dp';
import type { Frame, Json, Tracer, VisualState } from '../../engine/types';
import { CallTree, planCalls } from './calltree';
import { asStairs, bottomUpFills, plural } from './model';

export const MEMO_COUNTER = 'calls';
const FN = 'climb';

export const traceMemo: Tracer = (input) => {
  const { n } = asStairs(input);
  const tree = new CallTree(planCalls(n, true));
  const frames: Frame[] = [];
  const stack: string[] = [];
  const memo = new Map<number, number>();
  let hitShown = false;

  const memoText = () => `{${[...memo].map(([k, v]) => `${k}: ${v}`).join(', ')}}`;
  const vars = (k?: number, ways?: number): Frame['vars'] => [
    ['n', n],
    ['k', k ?? '—'],
    ['ways', ways ?? '—'],
    ['memo', memoText()],
  ];
  const memoPanel = (mark: { k: number; state: VisualState } | null = null): DPTableViewState => ({
    kind: 'dp',
    mode: 'table',
    rows: [
      {
        cells: Array.from({ length: n }, (_, c) => {
          const k = c + 1;
          const v = memo.get(k);
          return { value: v ?? null, state: mark?.k === k ? mark.state : v === undefined ? 'default' : 'done' };
        }),
      },
    ],
    colLabels: Array.from({ length: n }, (_, c) => String(c + 1)),
    arrows: [],
    paths: [],
    tags: [],
  });
  const push = (
    f: Omit<Frame, 'counter' | 'panels'>,
    active: string | null,
    mark: { k: number; state: VisualState } | null = null,
    rootFound = false,
  ) =>
    frames.push({
      ...f,
      panels: { calls: tree.panel({ fn: FN, active, stack, rootFound }), memo: memoPanel(mark) },
      counter: { label: MEMO_COUNTER, value: tree.made },
    });

  push({ step: 'init', narration: `Start with an empty memo, then ask for climb(${n}).`, vars: vars() }, null);

  const run = (): number => {
    const call = tree.calls[tree.made]!;
    tree.made++;
    const { k, id } = call;
    push({ step: 'call', narration: `Call climb(${k}). First, check the memo for ${k}.`, vars: vars(k) }, id);
    const known = memo.get(k);
    if (known !== undefined) {
      tree.values.set(id, known);
      const first = !hitShown;
      hitShown = true;
      push(
        {
          step: 'memo-hit',
          narration: `memo already has ${k} → ${known}. No new calls: climb(${k}) returns ${known} at once.`,
          vars: vars(k, known),
          effects: [
            {
              kind: 'fly',
              from: { panel: 'memo', id: `0,${k - 1}` },
              to: { panel: 'calls', id },
              label: String(known),
            },
          ],
          ...(first ? { keyMoment: { label: 'Memo hit' } } : {}),
        },
        id,
        { k, state: 'compare' },
      );
      return known;
    }
    let ways: number;
    let sum = '';
    if (k <= 2) {
      ways = k;
      push(
        { step: 'base', narration: `${k} is not in memo, and k = ${k} is small: ways = ${k}.`, vars: vars(k, ways) },
        id,
      );
    } else {
      stack.push(id);
      const left = run();
      const right = run();
      stack.pop();
      ways = left + right;
      sum = `climb(${k - 1}) + climb(${k - 2}) = ${left} + ${right} = ${ways}. `;
    }
    memo.set(k, ways);
    tree.values.set(id, ways);
    push(
      {
        step: 'store',
        narration: `${sum}Store memo[${k}] = ${ways}, then return it.`,
        vars: vars(k, ways),
      },
      id,
      { k, state: 'new' },
    );
    return ways;
  };

  const result = run();
  const calls = tree.made;
  const fills = bottomUpFills(n);
  push(
    {
      step: 'return',
      narration: `Return ${result}. ${plural(calls, 'call', 'calls')} in all; bottom-up fills ${plural(fills, 'step', 'steps')}.`,
      vars: vars(),
      keyMoment: { label: 'Same answer, more work' },
      compare: {
        mine: calls,
        optimal: fills,
        mineLabel: `Memo · ${plural(calls, 'call', 'calls')}`,
        optimalLabel: `Bottom-up · ${plural(fills, 'step', 'steps')} filled`,
      },
      result: result as Json,
    },
    null,
    null,
    true,
  );
  return frames;
};
