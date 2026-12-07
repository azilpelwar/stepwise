/**
 * Search in Rotated Sorted Array · binary search (default). Signature "keep the half that can hold it" (§9 P05,
 * VS-42): panel `nums` with pointers `lo`, `mid`, `hi`; the half that is in order gets a `range` band labelled
 * "sorted"; the discarded half `fold`s toward its edge and turns `done`. The `half` row (kind `need`) shows the one
 * comparison each step makes, so the reason for keeping a half is on screen (D-P05-1 in the reply: VS-41).
 */
import type { ArrayFold, ArrayPointer, ArrayRange } from '../../engine/schemas/array';
import type { NeedState } from '../../engine/schemas/need';
import type { Effect, Frame, Tracer, VisualState } from '../../engine/types';
import { asSearch, numsPanel, plural, show, span } from './model';

export const BINARY_SEARCH_COUNTER = 'cells read';

export const traceBinarySearch: Tracer = (input) => {
  const { nums, target } = asSearch(input);
  const n = nums.length;
  const frames: Frame[] = [];
  let reads = 0;
  let sortedShown = false;

  const vars = (lo: number, hi: number, mid?: number): Frame['vars'] => [
    ['target', target],
    ['lo', lo],
    ['hi', hi],
    ['mid', mid ?? '—'],
    ['nums[mid]', mid !== undefined ? nums[mid]! : '—'],
  ];
  /** Discarded regions: everything left of lo and right of hi, each packed toward its outer edge. */
  const folds = (lo: number, hi: number): ArrayFold[] => {
    const out: ArrayFold[] = [];
    if (lo > 0 && n > 0) out.push({ from: 0, to: Math.min(lo, n) - 1, edge: 'start' });
    if (hi < n - 1) out.push({ from: Math.max(hi, -1) + 1, to: n - 1, edge: 'end' });
    return out;
  };
  const pointers = (lo: number, hi: number, mid?: number): ArrayPointer[] => [
    { name: 'lo', index: lo, ...(mid === undefined ? { primary: true } : {}) },
    ...(mid !== undefined ? [{ name: 'mid', index: mid, primary: true }] : []),
    { name: 'hi', index: hi },
  ];
  const nums$ = (
    lo: number,
    hi: number,
    opts: { mid?: number; state?: (k: number) => VisualState | undefined; ranges?: ArrayRange[] } = {},
  ) =>
    numsPanel(nums, (k) => opts.state?.(k) ?? (k < lo || k > hi ? 'done' : 'default'), {
      pointers: pointers(lo, hi, opts.mid),
      ranges: opts.ranges ?? [],
      folds: folds(lo, hi),
    });
  const half = (label: string | undefined, equation: string, chip: NeedState['chip']): NeedState =>
    label ? { kind: 'need', label, equation, chip } : { kind: 'need', equation, chip };
  const idle = half('next cell to read', 'mid = ⌊(lo + hi) / 2⌋ =', null);
  const push = (f: Omit<Frame, 'counter'>) =>
    frames.push({ ...f, counter: { label: BINARY_SEARCH_COUNTER, value: reads } });

  let lo = 0;
  let hi = n - 1;
  push({
    step: 'init',
    narration:
      n > 0
        ? `Search all of nums: lo = 0, hi = ${hi}. Cut in half, and at least one half is always in order.`
        : 'nums is empty: lo = 0, hi = −1, so there is nothing to search.',
    panels: { nums: nums$(lo, hi), half: idle },
    vars: vars(lo, hi),
  });

  while (true) {
    if (lo > hi) {
      push({
        step: 'loop',
        narration: `lo = ${lo} > hi = ${show(hi)}: no cells are left that could hold ${target}.`,
        panels: { nums: nums$(lo, hi), half: half('range empty', `lo > hi →`, -1) },
        vars: vars(lo, hi),
      });
      break;
    }
    push({
      step: 'loop',
      narration: `lo ≤ hi, so ${span(lo, hi)} can still hold ${target}.`,
      panels: { nums: nums$(lo, hi), half: idle },
      vars: vars(lo, hi),
    });

    const mid = Math.floor((lo + hi) / 2);
    const m = nums[mid]!;
    reads++;
    push({
      step: 'mid',
      narration: `mid = ${mid}, halfway between ${lo} and ${hi}. Read nums[${mid}] = ${m}.`,
      panels: {
        nums: nums$(lo, hi, { mid, state: (k) => (k === mid ? 'compare' : undefined) }),
        half: half('cell read', `nums[${mid}] =`, m),
      },
      vars: vars(lo, hi, mid),
    });

    if (m === target) {
      const panels = {
        nums: nums$(lo, hi, { mid, state: (k) => (k === mid ? 'found' : undefined) }),
        half: half('match', `nums[${mid}] = target =`, target),
      };
      push({
        step: 'found',
        narration: `nums[${mid}] = ${m} is the target. Found it.`,
        panels,
        vars: vars(lo, hi, mid),
        keyMoment: { label: 'Found' },
      });
      push({
        step: 'return',
        narration: `Return ${mid}. That took ${plural(reads, 'cell read', 'cells read')} out of ${n}.`,
        panels,
        vars: vars(lo, hi, mid),
        result: mid,
      });
      return frames;
    }

    const rightSorted = m < nums[hi]!;
    const from = rightSorted ? mid : lo;
    const to = rightSorted ? hi : mid;
    const a = nums[from]!;
    const b = nums[to]!;
    const inside = rightSorted ? m < target && target <= b : a <= target && target < m;
    const band: ArrayRange = { from, to, label: 'sorted', state: 'range' };
    const key = sortedShown ? {} : { keyMoment: { label: 'Sorted half found' } };
    sortedShown = true;
    const where = from === to ? `cell ${from}` : `${span(from, to)} (${a} to ${b})`;
    push({
      step: rightSorted ? 'right-sorted' : 'left-sorted',
      narration:
        from === to
          ? `Only cell ${from} is left, and it isn't ${target}.`
          : `${m} ${rightSorted ? '<' : '>'} ${rightSorted ? b : nums[hi]}, so ${where} ${from === to ? 'is' : 'are'} in order. ${target} ${inside ? 'is' : "isn't"} in that span.`,
      panels: {
        nums: nums$(lo, hi, { mid, state: (k) => (k === mid ? 'compare' : undefined), ranges: [band] }),
        half: rightSorted
          ? half('right half in order', `${m} < ${target} ≤ ${b} ?`, inside ? 'yes' : 'no')
          : half('left half in order', `${a} ≤ ${target} < ${m} ?`, inside ? 'yes' : 'no'),
      },
      vars: vars(lo, hi, mid),
      ...key,
    });

    const goLeft = rightSorted ? !inside : inside;
    const dropFrom = goLeft ? mid : lo;
    const dropTo = goLeft ? hi : mid;
    if (goLeft) hi = mid - 1;
    else lo = mid + 1;
    const fold: Effect = { kind: 'fold', panel: 'nums', from: String(dropFrom), to: String(dropTo) };
    push({
      step: goLeft ? 'go-left' : 'go-right',
      narration: goLeft
        ? `Keep the left: drop ${span(dropFrom, dropTo)} and set hi = mid − 1 = ${show(hi)}.`
        : `Keep the right: drop ${span(dropFrom, dropTo)} and set lo = mid + 1 = ${lo}.`,
      panels: {
        nums: nums$(lo, hi),
        half: goLeft ? half('keep the left', 'hi = mid − 1 =', hi) : half('keep the right', 'lo = mid + 1 =', lo),
      },
      vars: vars(lo, hi, mid),
      effects: [fold],
    });
  }

  push({
    step: 'return',
    narration: `${target} isn't in nums. Return −1 after ${plural(reads, 'cell read', 'cells read')} out of ${n}.`,
    panels: { nums: nums$(lo, hi), half: half('range empty', 'lo > hi →', -1) },
    vars: vars(lo, hi),
    result: -1,
  });
  return frames;
};
