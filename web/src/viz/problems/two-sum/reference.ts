/**
 * Independent Two Sum reference (EN-22): sort positions by value and walk two pointers inward. Shares no code with
 * the tracers. Returns the pair's positions in ascending order, or [] when there is none.
 */
import type { Reference } from '../../engine/types';

export const referenceTwoSum: Reference = (input) => {
  const nums = input.nums as number[];
  const target = input.target as number;
  const order = nums.map((_, k) => k).sort((x, y) => nums[x]! - nums[y]! || x - y);
  let lo = 0;
  let hi = order.length - 1;
  while (lo < hi) {
    const sum = nums[order[lo]!]! + nums[order[hi]!]!;
    if (sum === target) {
      const a = order[lo]!;
      const b = order[hi]!;
      return a < b ? [a, b] : [b, a];
    }
    if (sum < target) lo++;
    else hi--;
  }
  return [];
};
