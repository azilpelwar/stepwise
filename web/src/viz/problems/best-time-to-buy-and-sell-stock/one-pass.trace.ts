/**
 * One pass (default). Signature "a falling floor" (§9 P03, VS-42): panel `prices` only. A reference line "min so
 * far" drops (`move`) whenever a new low appears; a bracket from the floor up to today's point shows today's
 * profit; the best bracket is kept as `ghost` "best". Counter: days read.
 */
import type { SeriesBracket, SeriesViewState } from '../../engine/schemas/series';
import type { Frame, Tracer, VisualState } from '../../engine/types';
import { asStock, dayLabel, plural, pricesNames, pricesPanel, signed } from './model';

export const ONE_PASS_COUNTER = 'days read';

export const traceOnePass: Tracer = (input, options) => {
  const { prices } = asStock(input);
  const names = pricesNames(options?.names, prices);
  const n = prices.length;
  const day = (k: number) => dayLabel(names, k);
  const frames: Frame[] = [];
  let low = prices[0] ?? 0;
  let lowDay = 0;
  let best = 0;
  let bestBuy = -1;
  let bestSell = -1;
  let days = 0;

  const vars = (price?: number, profit?: number): Frame['vars'] => [
    ['low', low],
    ['best', best],
    ['price', price ?? '—'],
    ['profit', profit ?? '—'],
  ];
  const ghost = (): SeriesBracket[] =>
    best > 0 ? [{ from: bestBuy, to: bestSell, label: `best ${signed(best)}`, state: 'ghost' }] : [];
  const panel = (k: number | null, current: SeriesBracket[] = [], keepGhost = true): SeriesViewState => {
    const state = (d: number): VisualState =>
      k === null ? 'default' : d === k ? 'active' : d === lowDay ? 'range' : d < k ? 'done' : 'default';
    return pricesPanel(prices, state, names, {
      pointers: k === null ? [] : [{ name: 'price', index: k, primary: true }],
      lines: n ? [{ id: 'low', kind: 'reference', value: low, label: `min so far = ${low}` }] : [],
      brackets: [...(keepGhost ? ghost() : []), ...current],
    });
  };
  const push = (f: Omit<Frame, 'counter'>) => frames.push({ ...f, counter: { label: ONE_PASS_COUNTER, value: days } });

  push({
    step: 'init',
    narration: n
      ? `Start with low = the first price, ${low}, and best = 0. Read each day once.`
      : 'No prices: nothing to trade.',
    panels: { prices: panel(null) },
    vars: vars(),
  });

  for (let k = 0; k < n; k++) {
    const price = prices[k]!;
    days++;
    push({
      step: 'loop',
      narration: `Read ${day(k)}: the price is ${price}.`,
      panels: { prices: panel(k) },
      vars: vars(price),
    });
    if (price < low) {
      const old = low;
      low = price;
      lowDay = k;
      push({
        step: 'new-min',
        narration: `${price} is below the old low of ${old}, so the floor drops to ${price}. Any later sale is best bought here.`,
        panels: { prices: panel(k) },
        vars: vars(price),
        keyMoment: { label: 'New low' },
      });
      continue;
    }
    const profit = price - low;
    const bracket: SeriesBracket = { from: lowDay, to: k, label: signed(profit), state: 'compare' };
    push({
      step: 'profit',
      narration: `Selling ${day(k)} after buying at the low: ${price} − ${low} = ${profit}.`,
      panels: { prices: panel(k, profit > 0 ? [bracket] : []) },
      vars: vars(price, profit),
    });
    if (profit > best) {
      const old = best;
      best = profit;
      bestBuy = lowDay;
      bestSell = k;
      push({
        step: 'update-best',
        narration: `${profit} beats the best so far (${old}). Keep it as the new best.`,
        panels: { prices: panel(k, [{ ...bracket, label: signed(profit), state: 'found' }], false) },
        vars: vars(price, profit),
        keyMoment: { label: 'New best profit' },
      });
    }
  }

  const state = (d: number): VisualState => (best > 0 && (d === bestBuy || d === bestSell) ? 'found' : 'done');
  const final = pricesPanel(prices, state, names, {
    lines: n ? [{ id: 'low', kind: 'reference', value: low, label: `min so far = ${low}` }] : [],
    brackets: best > 0 ? [{ from: bestBuy, to: bestSell, label: signed(best), state: 'found' }] : [],
  });
  push({
    step: 'return',
    narration:
      best > 0
        ? `Return ${best}: buy ${day(bestBuy)} at ${prices[bestBuy]}, sell ${day(bestSell)} at ${prices[bestSell]}. ${plural(n, 'day', 'days')}, each read once.`
        : `No day sold above the low before it. Return 0. ${plural(n, 'day', 'days')}, each read once.`,
    panels: { prices: final },
    vars: vars(),
    // EN-4 needs at least one key moment; only fall back to this one when the pass had none (e.g. [3, 3]).
    ...(frames.some((f) => f.keyMoment) ? {} : { keyMoment: { label: 'No profit: return 0' } }),
    result: best,
  });
  return frames;
};
