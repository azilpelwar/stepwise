/**
 * Independent Longest Common Subsequence reference (EN-22): top-down recursion on suffixes with a memo keyed by
 * "a,b". Shares no code with the tracers (which fill prefixes bottom-up).
 */
import type { Reference } from '../../engine/types';

export const referenceLcs: Reference = (input) => {
  const s = typeof input.text1 === 'string' ? input.text1 : '';
  const t = typeof input.text2 === 'string' ? input.text2 : '';
  const memo = new Map<string, number>();
  const best = (a: number, b: number): number => {
    if (a === s.length || b === t.length) return 0;
    const key = `${a},${b}`;
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    const v = s[a] === t[b] ? 1 + best(a + 1, b + 1) : Math.max(best(a + 1, b), best(a, b + 1));
    memo.set(key, v);
    return v;
  };
  return best(0, 0);
};
