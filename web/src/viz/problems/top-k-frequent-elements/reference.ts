/**
 * Independent Top K Frequent reference (EN-22): tally with a plain object, sort the distinct values by count
 * (descending), take the first k. Shares no code with the tracers. Order of the answer is irrelevant (`anyOrder`).
 */
import type { Reference } from '../../engine/types';

export const referenceTopK: Reference = (input) => {
  const nums = (input.nums as number[] | undefined) ?? [];
  const k = (input.k as number | undefined) ?? 0;
  const tally: Record<string, number> = {};
  for (const v of nums) tally[String(v)] = (tally[String(v)] ?? 0) + 1;
  return Object.entries(tally)
    .sort((a, b) => b[1] - a[1] || Number(a[0]) - Number(b[0]))
    .slice(0, Math.max(0, k))
    .map(([v]) => Number(v));
};
