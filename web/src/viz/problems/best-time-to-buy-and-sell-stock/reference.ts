/**
 * Independent reference (EN-22): walk from the last day backwards keeping the highest later price, so each day's
 * best sale is known. Shares no code with the tracers.
 */
import type { Reference } from '../../engine/types';

export const referenceMaxProfit: Reference = (input) => {
  const prices = input.prices as number[];
  let highAfter = -Infinity;
  let answer = 0;
  for (let k = prices.length - 1; k >= 0; k--) {
    if (highAfter - prices[k]! > answer) answer = highAfter - prices[k]!;
    highAfter = Math.max(highAfter, prices[k]!);
  }
  return answer;
};
