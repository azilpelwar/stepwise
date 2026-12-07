/**
 * Brute force. Signature "every buy, every sell" (§9 P03, VS-43): panels `prices` (SeriesView) and `pairs`
 * (PairGridView of buy day × sell day, cell = profit, negatives muted). For each buy day a horizontal guide line at
 * its price; each sell day draws a vertical profit bracket (`connect`); the pair grid fills (`fill`); the best is
 * kept as `ghost`. Ends on "Same answer, more work" with the comparison bars (FR-23, D-025).
 */
import type { PairCell, PairGridViewState } from '../../engine/schemas/pairgrid';
import type { SeriesBracket, SeriesViewState } from '../../engine/schemas/series';
import type { Frame, Tracer, VisualState } from '../../engine/types';
import { asStock, dayLabel, plural, pricesNames, pricesPanel, signed } from './model';

export const BRUTE_FORCE_COUNTER = 'pairs checked';

export const traceBruteForce: Tracer = (input, options) => {
  const { prices } = asStock(input);
  const names = pricesNames(options?.names, prices);
  const n = prices.length;
  const day = (k: number) => dayLabel(names, k);
  const frames: Frame[] = [];
  const grid: PairCell[] = [];
  let best = 0;
  let bestBuy = -1;
  let bestSell = -1;
  let checks = 0;

  const vars = (buy?: number, sell?: number, profit?: number): Frame['vars'] => [
    ['n', n],
    ['best', best],
    ['buy', buy ?? '—'],
    ['sell', sell ?? '—'],
    ['profit', profit ?? '—'],
  ];
  const pairs = (): PairGridViewState => ({
    kind: 'pairgrid',
    n,
    muteNegative: true,
    cells: grid.map((c) => ({ ...c })),
  });
  const settle = () => {
    for (const c of grid) if (c.state === 'active') c.state = 'done';
  };
  const ghost = (): SeriesBracket[] =>
    best > 0 ? [{ from: bestBuy, to: bestSell, label: `best ${signed(best)}`, state: 'ghost' }] : [];
  const series = (
    buy: number,
    sell: number | null,
    current: SeriesBracket[] = [],
    keepGhost = true,
  ): SeriesViewState => {
    const state = (d: number): VisualState =>
      d === buy ? 'active' : d === sell ? 'compare' : d < buy ? 'done' : 'default';
    return pricesPanel(prices, state, names, {
      pointers: [{ name: 'buy', index: buy, primary: true }, ...(sell === null ? [] : [{ name: 'sell', index: sell }])],
      lines: [{ id: 'buy', kind: 'guide', value: prices[buy]!, label: `buy at ${prices[buy]}` }],
      brackets: [...(keepGhost ? ghost() : []), ...current],
    });
  };
  const push = (f: Omit<Frame, 'counter'>) =>
    frames.push({ ...f, counter: { label: BRUTE_FORCE_COUNTER, value: checks } });

  push({
    step: 'init',
    narration: `Try every buy day with every later sell day: ${plural((n * (n - 1)) / 2, 'pair', 'pairs')}. best starts at 0.`,
    panels: { prices: pricesPanel(prices, () => 'default', names), pairs: pairs() },
    vars: vars(),
  });

  for (let buy = 0; buy < n; buy++) {
    settle();
    push({
      step: 'loop-buy',
      narration:
        buy < n - 1
          ? `Buy on ${day(buy)} at ${prices[buy]} and try selling on every later day.`
          : `Buy on ${day(buy)} at ${prices[buy]}: there is no later day to sell on.`,
      panels: { prices: series(buy, null), pairs: pairs() },
      vars: vars(buy),
    });
    for (let sell = buy + 1; sell < n; sell++) {
      checks++;
      const profit = prices[sell]! - prices[buy]!;
      settle();
      grid.push({ i: buy, j: sell, value: profit, state: 'active' });
      const bracket: SeriesBracket = {
        from: buy,
        to: sell,
        label: signed(profit),
        state: profit < 0 ? 'rejected' : 'compare',
      };
      push({
        step: 'check-sell',
        narration: `Sell on ${day(sell)} at ${prices[sell]}: ${prices[sell]} − ${prices[buy]} = ${profit}${profit < 0 ? ', a loss' : ''}.`,
        panels: { prices: series(buy, sell, [bracket]), pairs: pairs() },
        vars: vars(buy, sell, profit),
      });
      if (profit > best) {
        const old = best;
        for (const c of grid) if (c.state === 'ghost') c.state = 'done';
        best = profit;
        bestBuy = buy;
        bestSell = sell;
        grid[grid.length - 1]!.state = 'ghost';
        push({
          step: 'update-best',
          narration: `${profit} beats the best so far (${old}). Keep it as best.`,
          panels: { prices: series(buy, sell, [{ ...bracket, state: 'found' }], false), pairs: pairs() },
          vars: vars(buy, sell, profit),
          keyMoment: { label: 'New best' },
        });
      }
    }
  }

  settle();
  for (const c of grid) if (c.state === 'ghost') c.state = 'found';
  const state = (d: number): VisualState => (best > 0 && (d === bestBuy || d === bestSell) ? 'found' : 'done');
  push({
    step: 'return',
    narration: `Return ${best}. That took ${plural(checks, 'pair check', 'pair checks')}; one pass reads ${plural(n, 'day', 'days')}.`,
    panels: {
      prices: pricesPanel(prices, state, names, {
        brackets: best > 0 ? [{ from: bestBuy, to: bestSell, label: signed(best), state: 'found' }] : [],
      }),
      pairs: pairs(),
    },
    vars: vars(),
    keyMoment: { label: 'Same answer, more work' },
    compare: {
      mine: checks,
      optimal: n,
      mineLabel: `Brute force · ${plural(checks, 'pair', 'pairs')}`,
      optimalLabel: `One pass · ${plural(n, 'day', 'days')}`,
    },
    result: best,
  });
  return frames;
};
