/**
 * Top K Frequent · bucket sort (default). Signature "shelves by frequency" (§9 P13, VS-42): panels `nums`, `count`
 * (HashMapView) and `buckets` (BucketView, shelves 1…n). Counting: each value `fly`s into its count row. Then each
 * value `fly`s onto the shelf for its count and drops in; reading from the top shelf down collects k values
 * (`found`). Counter: "items placed". Key moments "Highest shelf first", "k collected".
 */
import type { BucketViewState } from '../../engine/schemas/bucket';
import type { Frame, Tracer, VisualState } from '../../engine/types';
import { pushCountFrames } from './counting';
import { asTopK, countPanel, listText, mapText, nameOf, numsNames, numsPanel, plural, tagName, times } from './model';

export const BUCKET_COUNTER = 'items placed';

export const traceBucketSort: Tracer = (input, options) => {
  const { nums, k } = asTopK(input);
  const names = numsNames(options?.names, nums);
  const named = (v: number) => nameOf(nums, names, v);
  const n = nums.length;
  const frames: Frame[] = [];
  const count = new Map<number, number>();
  const shelves: number[][] = Array.from({ length: n + 1 }, () => []);
  const top: number[] = [];
  let placed = 0;

  const vars = (num?: number, freq?: number): Frame['vars'] => [
    ['k', k],
    ['num', num ?? '—'],
    ['freq', freq ?? '—'],
    ['count', mapText(count)],
    ['top', listText(top)],
  ];
  type Marks = { scan?: number; fresh?: number };
  const bucketsPanel = (m: Marks = {}): BucketViewState => ({
    kind: 'bucket',
    bins: Array.from({ length: n }, (_, b) => {
      const f = b + 1;
      const binState: VisualState =
        m.scan === undefined ? 'default' : f === m.scan ? 'range' : f > m.scan ? 'done' : 'default';
      return {
        id: String(f),
        label: `×${f}`,
        state: binState,
        items: (shelves[f] ?? []).map((v) => {
          const state: VisualState = top.includes(v)
            ? 'found'
            : v === m.fresh
              ? 'new'
              : m.scan !== undefined && f > m.scan
                ? 'done'
                : 'default';
          const name = named(v);
          return name ? { id: String(v), value: v, state, name } : { id: String(v), value: v, state };
        }),
      };
    }),
    pointers: m.scan === undefined ? [] : [{ name: 'freq', index: m.scan - 1, primary: true }],
  });
  const push = (f: Omit<Frame, 'counter'>) => frames.push({ ...f, counter: { label: BUCKET_COUNTER, value: placed } });
  const numsAfter = () => numsPanel(nums, (x) => (top.includes(nums[x] as number) ? 'found' : 'done'), names);
  const countAfter = (active?: number) =>
    countPanel(count, (v) => (top.includes(v) ? 'found' : v === active ? 'active' : 'done'), named);

  push({
    step: 'init',
    narration: `Count each value, then shelve it by its count. A count is 1 to ${n}, so ${plural(n, 'shelf', 'shelves')} suffice.`,
    panels: {
      nums: numsPanel(nums, () => 'default', names),
      count: countPanel(count, () => 'default', named),
      buckets: bucketsPanel(),
    },
    vars: vars(),
  });

  pushCountFrames({
    nums,
    names,
    count,
    extraPanels: () => ({ buckets: bucketsPanel() }),
    vars: (num) => vars(num),
    push,
  });

  const entries = [...count];
  entries.forEach(([num, freq], e) => {
    shelves[freq]?.push(num);
    placed++;
    push({
      step: 'place',
      narration: `${num}${tagName(named(num))} appears ${times(freq)}: put it on shelf ${freq}.`,
      panels: {
        nums: numsPanel(nums, () => 'done', names),
        count: countPanel(
          count,
          (v) => (v === num ? 'active' : entries.findIndex(([x]) => x === v) < e ? 'done' : 'default'),
          named,
        ),
        buckets: bucketsPanel({ fresh: num }),
      },
      vars: vars(num, freq),
      effects: [
        {
          kind: 'fly',
          from: { panel: 'count', id: String(num) },
          to: { panel: 'buckets', id: String(num) },
          label: String(num),
        },
      ],
    });
  });

  let firstShelf = true;
  for (let freq = n; freq > 0; freq--) {
    const shelf = shelves[freq] ?? [];
    const here = shelf.length > 0;
    push({
      step: 'scan-shelf',
      narration: here
        ? `Shelf ${freq} holds ${listText(shelf)}: ${shelf.length === 1 ? 'it appears' : 'each appears'} ${times(freq)}.`
        : `Shelf ${freq} is empty: no value appears ${times(freq)}.`,
      panels: { nums: numsAfter(), count: countAfter(), buckets: bucketsPanel({ scan: freq }) },
      vars: vars(undefined, freq),
      ...(here && firstShelf ? { keyMoment: { label: 'Highest shelf first' } } : {}),
    });
    if (here) firstShelf = false;
    for (const num of shelf) {
      top.push(num);
      const done = top.length === k;
      push({
        step: 'take',
        narration: `Take ${num}${tagName(named(num))}: ${top.length} of ${k} collected.`,
        panels: { nums: numsAfter(), count: countAfter(num), buckets: bucketsPanel({ scan: freq }) },
        vars: vars(num, freq),
        ...(done ? { keyMoment: { label: 'k collected' } } : {}),
      });
      if (done) {
        push({
          step: 'return',
          narration: `Return ${listText(top)}. ${plural(placed, 'item', 'items')} placed and no sorting at all.`,
          panels: { nums: numsAfter(), count: countAfter(), buckets: bucketsPanel({ scan: freq }) },
          vars: vars(num, freq),
          result: [...top],
        });
        return frames;
      }
    }
  }

  // Reached only when k exceeds the distinct values (invalid input, EC-7): every shelf has been read.
  push({
    step: 'return',
    narration: `Every shelf has been read. Return ${listText(top)}.`,
    panels: { nums: numsAfter(), count: countAfter(), buckets: bucketsPanel() },
    vars: vars(),
    keyMoment: { label: 'Every shelf read' },
    result: [...top],
  });
  return frames;
};
