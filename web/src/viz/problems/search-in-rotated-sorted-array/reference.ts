/**
 * Independent reference (EN-22): undo the rotation (find the smallest value), then a plain binary search over the
 * unrotated order using modular positions. Shares no code with the tracers. Returns −1 when target is absent.
 */
import type { Reference } from '../../engine/types';

export const referenceSearch: Reference = (input) => {
  const nums = (input.nums as number[] | undefined) ?? [];
  const target = input.target as number;
  const n = nums.length;
  if (n === 0) return -1;
  let shift = 0;
  for (let k = 1; k < n; k++) if (nums[k]! < nums[shift]!) shift = k;
  let a = 0;
  let b = n - 1;
  while (a <= b) {
    const m = (a + b) >> 1;
    const at = (m + shift) % n;
    const v = nums[at]!;
    if (v === target) return at;
    if (v < target) a = m + 1;
    else b = m - 1;
  }
  return -1;
};
