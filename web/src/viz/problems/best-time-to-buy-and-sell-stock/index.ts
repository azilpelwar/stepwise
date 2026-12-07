/**
 * Best Time to Buy and Sell Stock (P03): explainer, two approaches with their signatures, inputs, reference.
 * Same module shape as Two Sum (D-035).
 */
import '../../engine/schemas/series';
import type { ProblemModule } from '../types';
import { BRUTE_FORCE_COUNTER, traceBruteForce } from './brute-force.trace';
import { explainStock } from './explainer';
import { inputs } from './inputs';
import { bruteForceLayout, explainerLayout, onePassLayout } from './layout';
import { asStock, bestTrade, dayLabel, pricesNames } from './model';
import { ONE_PASS_COUNTER, traceOnePass } from './one-pass.trace';
import { referenceMaxProfit } from './reference';

const stock: ProblemModule = {
  slug: 'best-time-to-buy-and-sell-stock',
  explainer: explainStock,
  explainerLayout,
  approaches: {
    'brute-force': {
      trace: traceBruteForce,
      panelKinds: { prices: 'series', pairs: 'pairgrid' },
      effectKinds: ['connect', 'fill'],
      counterLabel: BRUTE_FORCE_COUNTER,
      layout: bruteForceLayout,
    },
    'one-pass': {
      trace: traceOnePass,
      panelKinds: { prices: 'series' },
      effectKinds: ['move', 'emphasize'],
      counterLabel: ONE_PASS_COUNTER,
      layout: onePassLayout,
    },
  },
  inputs,
  reference: referenceMaxProfit,
  leadPanel: 'prices',
  orderInsensitive: false,
  resultDetails: (input, result, names) => {
    const { prices } = asStock(input);
    const trade = bestTrade(prices);
    if (typeof result !== 'number' || !trade || trade.profit !== result) return ['no trade makes money'];
    const named = pricesNames(names, prices);
    return [
      `buy ${dayLabel(named, trade.buy)} at ${prices[trade.buy]}`,
      `sell ${dayLabel(named, trade.sell)} at ${prices[trade.sell]}`,
    ];
  },
};

export default stock;
