/**
 * Best Time to Buy and Sell Stock explainer (FR-14, FR-15, §9 P03): what, never how.
 * Input (price points enter left to right with day labels and names) → Goal (points `compare`, a left-to-right time
 * arrow, "Buy on one day, sell on a later day. Make the most profit.") → Answer (buy and sell points `found`, a
 * bracket "+7", then the output) → Watch out (an arrow from a later low back to an earlier high, `rejected`).
 */
import type { SeriesBracket } from '../../engine/schemas/series';
import type { VisualState } from '../../engine/types';
import type { ProblemExplainer, ProblemExplainerFrame } from '../types';
import { asStock, bestTrade, dayLabel, pricesNames, pricesPanel, signed } from './model';

export const GOAL_TEXT = 'Buy on one day, sell on a later day. Make the most profit.';
const TIME = 'time';

/** The earlier-high / later-low pair with the largest drop (the trade you can't make), or null. */
function backwardPair(prices: readonly number[]): { high: number; low: number; gain: number } | null {
  let best: { high: number; low: number; gain: number } | null = null;
  for (let i = 0; i < prices.length; i++) {
    for (let j = i + 1; j < prices.length; j++) {
      const gain = prices[i]! - prices[j]!;
      if (gain > 0 && gain > (best?.gain ?? 0)) best = { high: i, low: j, gain };
    }
  }
  return best;
}

export const explainStock: ProblemExplainer = ({ input, scenario, watchOut }) => {
  const { prices } = asStock(input);
  const n = prices.length;
  const names = pricesNames(scenario?.names, prices);
  const meaning = scenario?.mapping.find(([from]) => from === 'prices')?.[1];
  const trade = bestTrade(prices);
  const best = trade?.profit ?? 0;
  const day = (k: number) => dayLabel(names, k);
  const time = (hidden: boolean) => ({ label: TIME, ...(hidden ? { hidden: true } : {}) });
  const answerState = (k: number): VisualState => (trade && (k === trade.buy || k === trade.sell) ? 'found' : 'done');
  const brackets: SeriesBracket[] = trade
    ? [{ from: trade.buy, to: trade.sell, label: signed(trade.profit), state: 'found' }]
    : [];

  const frames: ProblemExplainerFrame[] = [
    {
      chapter: 'input',
      narration: meaning
        ? `prices holds the ${meaning}, one value per day, oldest first.`
        : `prices lists ${n} daily ${n === 1 ? 'price' : 'prices'}, oldest first, starting at day 0.`,
      panels: { prices: pricesPanel(prices, () => 'default', names, { timeArrow: time(true) }) },
      enter: true,
      goal: '',
    },
    {
      chapter: 'input',
      narration: 'Each point is one day. Higher means more expensive; days run left to right.',
      panels: { prices: pricesPanel(prices, () => 'default', names, { timeArrow: time(false) }) },
      goal: '',
    },
    {
      chapter: 'goal',
      narration: scenario?.narration.goal ?? GOAL_TEXT,
      panels: { prices: pricesPanel(prices, () => 'compare', names, { timeArrow: time(false) }) },
      goal: 'max(sell − buy), with buy before sell',
    },
    {
      chapter: 'answer',
      narration: trade
        ? `Buy ${day(trade.buy)} at ${prices[trade.buy]}, sell ${day(trade.sell)} at ${prices[trade.sell]}: ${prices[trade.sell]} − ${prices[trade.buy]} = ${best}.`
        : n === 1
          ? 'With one day there is no later day to sell on.'
          : 'No later price is ever above an earlier one, so every trade loses money or breaks even.',
      panels: { prices: pricesPanel(prices, answerState, names, { brackets, timeArrow: time(false) }) },
      goal: '',
    },
    {
      chapter: 'answer',
      narration:
        scenario?.narration.answer ??
        (trade ? `The answer is that profit: ${best}.` : 'So the answer is 0: do not trade.'),
      panels: { prices: pricesPanel(prices, answerState, names, { brackets, timeArrow: time(false) }) },
      output: best,
      goal: '',
    },
  ];

  // Without a watchOut the Answer chapter gets one more beat (FR-14's 6-frame minimum): the buy and sell points turn
  // `found` first, then the bracket draws, then the output (§9 P03). With no profitable trade, the flat or falling
  // prices are shown first.
  if (!watchOut) {
    frames.splice(3, 0, {
      chapter: 'answer',
      narration: trade
        ? `These two days: buy ${day(trade.buy)} at ${prices[trade.buy]}, sell ${day(trade.sell)} at ${prices[trade.sell]}.`
        : n === 1
          ? `${day(0)} is the only day, at ${prices[0]}.`
          : `From ${day(0)} to ${day(n - 1)} the price never goes up.`,
      panels: {
        prices: pricesPanel(prices, trade ? answerState : () => 'default', names, { timeArrow: time(false) }),
      },
      goal: '',
    });
  }

  if (watchOut) {
    const back = backwardPair(prices);
    const pair = back ?? (n >= 2 ? { high: 0, low: n - 1, gain: prices[0]! - prices[n - 1]! } : null);
    const generic = pair
      ? `Buying ${day(pair.low)} at ${prices[pair.low]} to sell ${day(pair.high)} at ${prices[pair.high]} would go back in time. Not allowed.`
      : "One day only: you can't buy and then sell later, so the answer is 0.";
    frames.push({
      chapter: 'watch-out',
      narration: scenario?.narration.watchOut ?? generic,
      panels: {
        prices: pricesPanel(
          prices,
          (k) => (pair && (k === pair.low || k === pair.high) ? 'rejected' : answerState(k)),
          names,
          {
            brackets,
            timeArrow: time(false),
            arrows: pair
              ? [
                  {
                    from: pair.low,
                    to: pair.high,
                    label: pair.gain > 0 ? `${signed(pair.gain)}: sell before buy` : 'sell before buy',
                    state: 'rejected',
                  },
                ]
              : [],
          },
        ),
      },
      output: best,
      goal: '',
    });
  }
  return frames;
};
