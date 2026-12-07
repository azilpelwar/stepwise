/**
 * Independent Valid Parentheses reference (EN-22): a recursive-descent reader. A balanced string is a sequence of
 * groups, each an opener, a balanced string, and the closer of the same kind. Shares no code with the tracers.
 */
import type { Reference } from '../../engine/types';

const CLOSER: Readonly<Record<string, string>> = { '(': ')', '[': ']', '{': '}' };

export const referenceValidParentheses: Reference = (input) => {
  const s = typeof input.s === 'string' ? input.s : '';
  let at = 0;
  // Reads groups until a character that is not an opener; returns false on a broken group.
  const sequence = (depth: number): boolean => {
    while (at < s.length && CLOSER[s[at]!] !== undefined) {
      const want = CLOSER[s[at]!]!;
      at++;
      if (!sequence(depth + 1)) return false;
      if (s[at] !== want) return false;
      at++;
    }
    return depth > 0 || at === s.length;
  };
  return sequence(0);
};
