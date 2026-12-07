/**
 * Top K Frequent · heap. Signature "a small heap guards the top k" (§9 P13, VS-43): panels `nums`, `count`
 * (HashMapView) and `heap` (HeapView, a min-heap of size k). Counting: each value `fly`s into its count row. Then each
 * (count, value) pair `fly`s into the heap and sifts up with `swap`s; when the heap exceeds k, the root `exit`s
 * labelled "evicted" and the last item sifts down. Counter: "heap operations" (pushes, pops and swaps, so the log k
 * cost per value is visible). Key moments "Evicted the smallest" (first eviction), "Top k ready"; ends on
 * "Same answer, more work" against bucket sort (FR-23, D-025).
 *
 * The heap compares (count, value) pairs like Python's tuples and the JS/TS `MinHeap` helper. (count, value) pairs are
 * unique, so heapq and MinHeap give identical arrays after every push/pop; only heapq's internal pop path differs and
 * the code shows it as one line.
 */
import type { HeapViewState } from '../../engine/schemas/heap';
import type { Frame, Tracer, VisualState } from '../../engine/types';
import { traceBucketSort } from './bucket-sort.trace';
import { pushCountFrames } from './counting';
import {
  asTopK,
  countPanel,
  countValues,
  listText,
  mapText,
  nameOf,
  numsNames,
  numsPanel,
  plural,
  tagName,
  times,
} from './model';

export const HEAP_COUNTER = 'heap operations';

type Entry = { num: number; freq: number };

const less = (a: Entry, b: Entry): boolean => a.freq < b.freq || (a.freq === b.freq && a.num < b.num);
const pair = (e: Entry): string => `(${e.freq}, ${e.num})`;

export const traceHeap: Tracer = (input, options) => {
  const { nums, k } = asTopK(input);
  const names = numsNames(options?.names, nums);
  const named = (v: number) => nameOf(nums, names, v);
  const frames: Frame[] = [];
  const count = new Map<number, number>();
  const heap: Entry[] = [];
  const slots = Math.min(countValues(nums).size, Math.max(0, k) + 1);
  let top: number[] = [];
  let ops = 0;
  let evictions = 0;

  const vars = (num?: number, freq?: number): Frame['vars'] => [
    ['k', k],
    ['num', num ?? '—'],
    ['freq', freq ?? '—'],
    ['count', mapText(count)],
    ['heap', `[${heap.map(pair).join(', ')}]`],
    ['top', listText(top)],
  ];
  type Marks = { fresh?: number; compare?: readonly number[]; found?: boolean; evicted?: Entry };
  const heapPanel = (m: Marks = {}): HeapViewState => ({
    kind: 'heap',
    slots,
    limit: k,
    items: heap.map((e, i) => {
      const state: VisualState = m.found
        ? 'found'
        : m.fresh === e.num
          ? 'new'
          : m.compare?.includes(i)
            ? 'compare'
            : 'default';
      const name = named(e.num);
      const item = { id: String(e.num), value: e.num, sub: `×${e.freq}`, state };
      return name ? { ...item, name } : item;
    }),
    evicted: m.evicted ? { id: String(m.evicted.num), value: m.evicted.num, sub: `×${m.evicted.freq}` } : null,
  });
  const push = (f: Omit<Frame, 'counter'>) => frames.push({ ...f, counter: { label: HEAP_COUNTER, value: ops } });
  const done = (v: number[]) => (x: number) => (v.includes(x) ? 'found' : 'done') as VisualState;

  push({
    step: 'init',
    narration: `Count each value, then keep the best ${k} in a min-heap: the smallest count always sits on top.`,
    panels: {
      nums: numsPanel(nums, () => 'default', names),
      count: countPanel(count, () => 'default', named),
      heap: heapPanel(),
    },
    vars: vars(),
  });

  pushCountFrames({ nums, names, count, extraPanels: () => ({ heap: heapPanel() }), vars: (num) => vars(num), push });

  const entries = [...count];
  const numsDone = numsPanel(nums, () => 'done', names);
  entries.forEach(([num, freq], e) => {
    const countNow = () =>
      countPanel(
        count,
        (v) => (v === num ? 'active' : entries.findIndex(([x]) => x === v) < e ? 'done' : 'default'),
        named,
      );
    const entry = { num, freq };
    heap.push(entry);
    ops++;
    push({
      step: 'push',
      narration: `Push ${pair(entry)}: ${num}${tagName(named(num))} appears ${times(freq)}.`,
      panels: { nums: numsDone, count: countNow(), heap: heapPanel({ fresh: num }) },
      vars: vars(num, freq),
      effects: [
        {
          kind: 'fly',
          from: { panel: 'count', id: String(num) },
          to: { panel: 'heap', id: String(num) },
          label: pair(entry),
        },
      ],
    });

    // Sift up: swap with the parent while smaller.
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      const child = heap[i] as Entry;
      const up = heap[parent] as Entry;
      if (!less(child, up)) break;
      heap[i] = up;
      heap[parent] = child;
      ops++;
      push({
        step: 'sift',
        narration:
          child.freq < up.freq
            ? `Count ${child.freq} < ${up.freq}: ${pair(child)} swaps up past ${pair(up)}.`
            : `Same count, smaller value: ${pair(child)} swaps up past ${pair(up)}.`,
        panels: { nums: numsDone, count: countNow(), heap: heapPanel({ compare: [parent, i] }) },
        vars: vars(num, freq),
      });
      i = parent;
    }

    if (heap.length > k) {
      const root = heap[0] as Entry;
      const last = heap.pop() as Entry;
      if (heap.length > 0) heap[0] = last;
      ops++;
      evictions++;
      push({
        step: 'evict',
        narration: `The heap holds ${k + 1}, more than k = ${k}: evict the root ${pair(root)}, the smallest count.`,
        panels: {
          nums: numsDone,
          count: countNow(),
          heap: heapPanel({ evicted: root, compare: heap.length > 1 ? [0] : [] }),
        },
        vars: vars(num, freq),
        ...(evictions === 1 ? { keyMoment: { label: 'Evicted the smallest' } } : {}),
      });
      // Sift down the item moved to the root.
      let j = 0;
      for (;;) {
        const left = 2 * j + 1;
        const right = left + 1;
        let small = j;
        if (left < heap.length && less(heap[left] as Entry, heap[small] as Entry)) small = left;
        if (right < heap.length && less(heap[right] as Entry, heap[small] as Entry)) small = right;
        if (small === j) break;
        const a = heap[j] as Entry;
        const b = heap[small] as Entry;
        heap[j] = b;
        heap[small] = a;
        ops++;
        push({
          step: 'evict',
          narration: `Sift down: ${pair(a)} swaps with its smaller child ${pair(b)}.`,
          panels: { nums: numsDone, count: countNow(), heap: heapPanel({ compare: [j, small] }) },
          vars: vars(num, freq),
        });
        j = small;
      }
    }
  });

  top = heap.map((e) => e.num);
  const topNames = top.map((v) => named(v)).filter(Boolean);
  push({
    step: 'collect',
    narration:
      topNames.length === top.length && top.length > 0
        ? `Only the top ${k} are left: ${topNames.join(', ')}. Read their values.`
        : `Only the top ${k} are left in the heap: ${listText(top)}.`,
    panels: {
      nums: numsPanel(nums, done(top), names),
      count: countPanel(count, done(top), named),
      heap: heapPanel({ found: true }),
    },
    vars: vars(),
    keyMoment: { label: 'Top k ready' },
  });

  const placed = traceBucketSort({ nums, k }).at(-1)?.counter.value ?? 0;
  push({
    step: 'return',
    narration: `Return ${listText(top)}. That took ${plural(ops, 'heap operation', 'heap operations')}; bucket sort places ${plural(placed, 'item', 'items')}.`,
    panels: {
      nums: numsPanel(nums, done(top), names),
      count: countPanel(count, done(top), named),
      heap: heapPanel({ found: true }),
    },
    vars: vars(),
    keyMoment: { label: 'Same answer, more work' },
    compare: {
      mine: ops,
      optimal: placed,
      mineLabel: `Heap · ${plural(ops, 'operation', 'operations')}`,
      optimalLabel: `Bucket sort · ${plural(placed, 'item', 'items')} placed`,
    },
    result: [...top],
  });
  return frames;
};
