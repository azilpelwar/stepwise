/** Best Time to Buy and Sell Stock input and the helpers its explainer and tracers share. */
import type { SeriesViewState } from '../../engine/schemas/series';
import type { ProblemInput, Scenario, VisualState } from '../../engine/types';
import { namesFor } from '../scenarioNames';

export type StockInput = { prices: number[] };

export function asStock(input: ProblemInput): StockInput {
  return { prices: [...(input.prices as number[])] };
}

export function pricesNames(
  names: Scenario['names'] | undefined,
  prices: readonly number[],
): Array<string | undefined> {
  return namesFor(names, 'prices', prices);
}

/** "Tue" with scenario names, else "day 1" (EN-10). */
export function dayLabel(names: ReadonlyArray<string | undefined>, k: number): string {
  return names[k] ?? `day ${k}`;
}

/** "+7", "−3" or "0". */
export function signed(v: number): string {
  return v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0';
}

export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export type SeriesExtras = Partial<Pick<SeriesViewState, 'pointers' | 'lines' | 'brackets' | 'arrows' | 'timeArrow'>>;

/** The `prices` SeriesView state: one point per day with its state and scenario name. */
export function pricesPanel(
  prices: readonly number[],
  state: (k: number) => VisualState,
  names: ReadonlyArray<string | undefined>,
  extras: SeriesExtras = {},
): SeriesViewState {
  return {
    kind: 'series',
    points: prices.map((value, k) => {
      const name = names[k];
      return name ? { value, state: state(k), name } : { value, state: state(k) };
    }),
    pointers: extras.pointers ?? [],
    lines: extras.lines ?? [],
    brackets: extras.brackets ?? [],
    arrows: extras.arrows ?? [],
    ...(extras.timeArrow ? { timeArrow: extras.timeArrow } : {}),
  };
}

/**
 * The answer's days: the first sell day reaching the best profit, bought on the earliest lowest day before it.
 * null when no trade makes money.
 */
export function bestTrade(prices: readonly number[]): { buy: number; sell: number; profit: number } | null {
  let lowDay = 0;
  let best: { buy: number; sell: number; profit: number } | null = null;
  for (let k = 1; k < prices.length; k++) {
    if (prices[k]! < prices[lowDay]!) lowDay = k;
    const profit = prices[k]! - prices[lowDay]!;
    if (profit > (best?.profit ?? 0)) best = { buy: lowDay, sell: k, profit };
  }
  return best;
}
