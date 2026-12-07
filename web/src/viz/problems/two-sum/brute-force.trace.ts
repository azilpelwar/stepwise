/**
 * Two Sum · brute force. Signature "every pair, visibly" (§9 P01, VS-43): panels `nums` and `pairs`. Pointers `i`, `j`;
 * an arc between them labelled "3 + 5 = 8 ≠ 13" (`compare`) or "8 + 5 = 13" (`found`); the pair grid fills one cell
 * per check (`fill`). Ends on "Same answer, more work" with the comparison bars (FR-23, D-025).
 * Reproduces the prototype's `traceBrute()`.
 */
import type { ArrayArc } from '../../engine/schemas/array';
import type { PairCell, PairGridViewState } from '../../engine/schemas/pairgrid';
import type { Frame, Tracer, VisualState } from '../../engine/types';
import { traceHashMap } from './hash-map.trace';
import { asTwoSum, numsNames, numsPanel, par, plural } from './model';

export const BRUTE_FORCE_COUNTER = 'pair sums checked';

export const traceBruteForce: Tracer = (input, options) => {
  const { nums, target } = asTwoSum(input);
  const names = numsNames(options?.names, nums);
  const n = nums.length;
  const frames: Frame[] = [];
  const grid: PairCell[] = [];
  let checks = 0;

  const vars = (i?: number, j?: number, sum?: number): Frame['vars'] => [
    ['target', target],
    ['n', n],
    ['i', i ?? '—'],
    ['j', j ?? '—'],
    ['nums[i] + nums[j]', sum ?? '—'],
  ];
  const pairs = (): PairGridViewState => ({ kind: 'pairgrid', n, cells: grid.map((c) => ({ ...c })) });
  const settle = () => {
    for (const c of grid) if (c.state === 'active') c.state = 'done';
  };
  const push = (f: Omit<Frame, 'counter'>) =>
    frames.push({ ...f, counter: { label: BRUTE_FORCE_COUNTER, value: checks } });

  push({
    step: 'init',
    narration: `Try every pair of positions. ${n} numbers make ${plural((n * (n - 1)) / 2, 'pair', 'pairs')}.`,
    panels: { nums: numsPanel(nums, () => 'default', names), pairs: pairs() },
    vars: vars(),
  });

  for (let i = 0; i < n; i++) {
    settle();
    push({
      step: 'loop-i',
      narration: `Fix i = ${i} (value ${nums[i]}) and pair it with every later position.`,
      panels: {
        nums: numsPanel(nums, (k) => (k < i ? 'done' : k === i ? 'active' : 'default'), names, {
          pointers: [{ name: 'i', index: i, primary: true }],
        }),
        pairs: pairs(),
      },
      vars: vars(i),
    });
    for (let j = i + 1; j < n; j++) {
      checks++;
      const a = nums[i] as number;
      const b = nums[j] as number;
      const sum = a + b;
      const ok = sum === target;
      settle();
      grid.push({ i, j, value: sum, state: ok ? 'found' : 'active' });
      const state = (k: number): VisualState =>
        ok && (k === i || k === j) ? 'found' : k < i ? 'done' : k === i ? 'active' : k === j ? 'compare' : 'default';
      const arcs: ArrayArc[] = [
        {
          from: i,
          to: j,
          label: ok ? `${a} + ${par(b)} = ${sum}` : `${a} + ${par(b)} = ${sum} ≠ ${target}`,
          state: ok ? 'found' : 'compare',
        },
      ];
      const pointers = [
        { name: 'i', index: i, primary: true },
        { name: 'j', index: j },
      ];
      const panels = { nums: numsPanel(nums, state, names, { pointers, arcs }), pairs: pairs() };
      push({
        step: 'check',
        narration: ok
          ? `${a} + ${par(b)} = ${target}. This pair works.`
          : `${a} + ${par(b)} = ${sum}, not ${target}. Next pair.`,
        panels,
        vars: vars(i, j, sum),
        ...(ok ? { keyMoment: { label: 'Found the pair' } } : {}),
      });
      if (ok) {
        const lookups = traceHashMap({ nums, target }).at(-1)?.counter.value ?? 0;
        push({
          step: 'return',
          narration: `Return [${i}, ${j}]. That took ${plural(checks, 'pair check', 'pair checks')}; the hash map needs ${plural(lookups, 'lookup', 'lookups')} here.`,
          panels,
          vars: vars(i, j, sum),
          keyMoment: { label: 'Same answer, more work' },
          compare: {
            mine: checks,
            optimal: lookups,
            mineLabel: `Brute force · ${plural(checks, 'check', 'checks')}`,
            optimalLabel: `Hash map · ${plural(lookups, 'lookup', 'lookups')}`,
          },
          result: [i, j],
        });
        return frames;
      }
    }
  }

  // Unreachable for valid input (exactly one pair); kept so any input ends on `return` (EC-7).
  settle();
  push({
    step: 'return',
    narration: 'No pair found. Return an empty list.',
    panels: { nums: numsPanel(nums, () => 'done', names), pairs: pairs() },
    vars: vars(),
    result: [],
  });
  return frames;
};
