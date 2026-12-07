/**
 * Climbing Stairs · recursion. Signature "the call tree explodes" (§9 P10, VS-43): panel `calls` (RecursionTreeView).
 * Every climb(k) spawns climb(k − 1) and climb(k − 2); identical subtrees share a faint letter so the repeated work
 * shows, and the call counter climbs. Ends on "Same answer, more work" with the comparison bars (FR-23, D-025).
 */
import type { Frame, Json, Tracer } from '../../engine/types';
import { CallTree, planCalls } from './calltree';
import { asStairs, bottomUpFills, plural } from './model';

export const RECURSION_COUNTER = 'calls';
const FN = 'climb';

export const traceRecursion: Tracer = (input) => {
  const { n } = asStairs(input);
  const tree = new CallTree(planCalls(n, false));
  const frames: Frame[] = [];
  const stack: string[] = [];
  let repeatShown = false;

  const vars = (k?: number, left?: number, right?: number): Frame['vars'] => [
    ['n', n],
    ['k', k ?? '—'],
    ['climb(k - 1)', left ?? '—'],
    ['climb(k - 2)', right ?? '—'],
  ];
  const push = (f: Omit<Frame, 'counter' | 'panels'>, active: string | null, extra: { rootFound?: boolean } = {}) =>
    frames.push({
      ...f,
      panels: { calls: tree.panel({ fn: FN, active, stack, groups: true, rootFound: extra.rootFound }) },
      counter: { label: RECURSION_COUNTER, value: tree.made },
    });

  push({ step: 'init', narration: `Ask for climb(${n}): the number of ways to reach step ${n}.`, vars: vars() }, null);

  const run = (): number => {
    const index = tree.made;
    const call = tree.calls[index]!;
    tree.made++;
    const { k, id } = call;
    const again = tree.seenBefore(index);
    const first = again && !repeatShown;
    if (first) repeatShown = true;
    push(
      {
        step: 'call',
        narration: again
          ? `climb(${k}) again: this exact staircase was already solved once. Solve it all over.`
          : `Call climb(${k}): how many ways reach step ${k}?`,
        vars: vars(k),
        ...(first ? { keyMoment: { label: 'Same work again' } } : {}),
      },
      id,
    );
    if (k <= 2) {
      tree.values.set(id, k);
      push({ step: 'base', narration: `k = ${k} is small: climb(${k}) returns ${k} directly.`, vars: vars(k) }, id);
      return k;
    }
    stack.push(id);
    const left = run();
    const right = run();
    stack.pop();
    const ways = left + right;
    tree.values.set(id, ways);
    push(
      {
        step: 'combine',
        narration: `climb(${k}) = climb(${k - 1}) + climb(${k - 2}) = ${left} + ${right} = ${ways}.`,
        vars: vars(k, left, right),
      },
      id,
    );
    return ways;
  };

  const result = run();
  const calls = tree.made;
  const fills = bottomUpFills(n);
  push(
    {
      step: 'return',
      narration: `Return ${result}. That took ${plural(calls, 'call', 'calls')}; bottom-up fills ${plural(fills, 'step', 'steps')}.`,
      vars: vars(),
      keyMoment: { label: 'Same answer, more work' },
      compare: {
        mine: calls,
        optimal: fills,
        mineLabel: `Recursion · ${plural(calls, 'call', 'calls')}`,
        optimalLabel: `Bottom-up · ${plural(fills, 'step', 'steps')} filled`,
      },
      result: result as Json,
    },
    null,
    { rootFound: true },
  );
  return frames;
};
