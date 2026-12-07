/**
 * Search in Rotated Sorted Array · linear scan. Signature "read every cell" (§9 P05, VS-43): panel `nums`; pointer
 * `i` walks (`move`); each read turns the cell `compare`, then `done`. The counter climbs with every read. Ends on
 * "Same answer, more work" with the comparison bars against binary search on the same input (FR-23, D-025).
 */
import type { Frame, Tracer, VisualState } from '../../engine/types';
import { traceBinarySearch } from './binary-search.trace';
import { asSearch, numsPanel, plural } from './model';

export const LINEAR_SCAN_COUNTER = 'cells read';

export const traceLinearScan: Tracer = (input) => {
  const { nums, target } = asSearch(input);
  const n = nums.length;
  const frames: Frame[] = [];
  let reads = 0;

  const vars = (i?: number): Frame['vars'] => [
    ['target', target],
    ['n', n],
    ['i', i ?? '—'],
    ['nums[i]', i !== undefined && i < n ? nums[i]! : '—'],
  ];
  const push = (f: Omit<Frame, 'counter'>) =>
    frames.push({ ...f, counter: { label: LINEAR_SCAN_COUNTER, value: reads } });
  const panel = (i: number | undefined, state: (k: number) => VisualState) =>
    numsPanel(nums, state, { pointers: i === undefined ? [] : [{ name: 'i', index: i, primary: true }] });

  push({
    step: 'init',
    narration: `Read the ${plural(n, 'cell', 'cells')} one by one from the left, ignoring that they are in order.`,
    panels: { nums: panel(undefined, () => 'default') },
    vars: vars(),
  });

  const finish = (i: number | undefined, result: number, state: (k: number) => VisualState) => {
    const binary = traceBinarySearch({ nums, target }).at(-1)?.counter.value ?? 0;
    const head = result >= 0 ? `Return ${result}` : 'Return −1';
    const tail = reads <= binary ? ' Lucky here; on long lists the scan reads far more.' : '';
    push({
      step: 'return',
      narration: `${head} after ${plural(reads, 'cell read', 'cells read')}; binary search reads ${binary} here.${tail}`,
      panels: { nums: panel(i, state) },
      vars: vars(i),
      keyMoment: { label: 'Same answer, more work' },
      compare: {
        mine: reads,
        optimal: binary,
        mineLabel: `Linear scan · ${plural(reads, 'cell read', 'cells read')}`,
        optimalLabel: `Binary search · ${plural(binary, 'cell read', 'cells read')}`,
      },
      result,
    });
  };

  for (let i = 0; i < n; i++) {
    const before = (k: number): VisualState => (k < i ? 'done' : 'default');
    push({
      step: 'loop',
      narration: `i = ${i}: the next cell.`,
      panels: { nums: panel(i, (k) => (k === i ? 'active' : before(k))) },
      vars: vars(i),
    });
    reads++;
    const v = nums[i]!;
    if (v === target) {
      const found = (k: number): VisualState => (k === i ? 'found' : before(k));
      push({
        step: 'check',
        narration: `nums[${i}] = ${v} is the target. Found it.`,
        panels: { nums: panel(i, found) },
        vars: vars(i),
        keyMoment: { label: 'Found' },
      });
      finish(i, i, found);
      return frames;
    }
    const last = i === n - 1;
    push({
      step: 'check',
      narration: last
        ? `nums[${i}] = ${v}, not ${target}, and that was the last cell. Not here.`
        : `nums[${i}] = ${v}, not ${target}. Move on.`,
      panels: { nums: panel(i, (k) => (k === i ? 'compare' : before(k))) },
      vars: vars(i),
      ...(last ? { keyMoment: { label: 'Not here' } } : {}),
    });
  }

  finish(undefined, -1, () => 'done');
  return frames;
};
