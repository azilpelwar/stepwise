/**
 * Independent reference (EN-22): checks every substring with a set of its characters and keeps the longest one
 * without a repeat. Quadratic and plain on purpose; shares no code with the tracers.
 */
import type { Reference } from '../../engine/types';

export const referenceLongestRun: Reference = (input) => {
  const s = typeof input.s === 'string' ? input.s : '';
  let best = 0;
  for (let i = 0; i < s.length; i++) {
    const chars = new Set<string>();
    for (let j = i; j < s.length && !chars.has(s.charAt(j)); j++) {
      chars.add(s.charAt(j));
      best = Math.max(best, j - i + 1);
    }
  }
  return best;
};
