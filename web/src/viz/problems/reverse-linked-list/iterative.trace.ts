/**
 * Reverse Linked List · iterative (default). Signature "flip one arrow, walk on" (§9 P06, VS-42): panel `list` with
 * tags `prev`, `curr`, `next`; each flip redraws one arrow backward (`connect`), and a `range` band "reversed" grows
 * from the left. Counter: arrows flipped. Key moments "First arrow flipped" and "New head".
 */
import type { ListPointer, ListRange } from '../../engine/schemas/list';
import type { Frame, Json, Tracer, VisualState } from '../../engine/types';
import { asReverse, headNames, listPanel, nodeLabel, plural } from './model';

export const ITERATIVE_COUNTER = 'arrows flipped';

export const traceIterative: Tracer = (input, options) => {
  const { head: values } = asReverse(input);
  const names = headNames(options?.names, values);
  const n = values.length;
  const frames: Frame[] = [];
  const next: Array<number | null> = values.map((_, k) => (k + 1 < n ? k + 1 : null));
  let flips = 0;

  const label = (k: number) => nodeLabel(values[k] as number, names[k]);
  const valueAt = (k: number | null): Json => (k === null || k < 0 || k >= n ? null : (values[k] as number));
  const vars = (prev: number | null, curr: number | null, nxt?: number | null): Frame['vars'] => [
    ['prev', valueAt(prev)],
    ['curr', valueAt(curr)],
    ['next', nxt === undefined ? '—' : valueAt(nxt)],
  ];
  const pointers = (prev: number, curr: number, nxt?: number): ListPointer[] => [
    { name: 'prev', index: prev },
    { name: 'curr', index: curr, primary: true },
    ...(nxt === undefined ? [] : [{ name: 'next', index: nxt }]),
  ];
  const band = (to: number): ListRange[] => (to >= 0 ? [{ from: 0, to, label: 'reversed', state: 'range' }] : []);
  // The first node's null arrow ends at the start slot once it is flipped (also for a one-node list).
  const panel = (state: (k: number) => VisualState, ptrs: ListPointer[], reversedTo: number) =>
    listPanel(
      values,
      next,
      state,
      names,
      { pointers: ptrs, ranges: band(reversedTo) },
      reversedTo >= 0 ? ['start'] : [],
    );
  const push = (f: Omit<Frame, 'counter'>) =>
    frames.push({ ...f, counter: { label: ITERATIVE_COUNTER, value: flips } });

  push({
    step: 'init',
    narration:
      n === 0
        ? 'Start with prev = null and curr = head. head is null: the list is empty.'
        : `Start with prev = null and curr = head, ${label(0)}. Nothing is reversed yet.`,
    panels: { list: panel(() => 'default', pointers(-1, 0), -1) },
    vars: vars(null, n === 0 ? null : 0),
  });

  for (let k = 0; k < n; k++) {
    const after = k + 1;
    const st = (j: number): VisualState => (j === k ? 'active' : 'default');
    push({
      step: 'save-next',
      narration:
        after < n
          ? `Save next = ${label(after)} first, so the rest of the list stays reachable.`
          : `Save next = null: ${label(k)} is the last node.`,
      panels: { list: panel(st, pointers(k - 1, k, after), k - 1) },
      vars: vars(k - 1, k, after),
    });

    next[k] = k > 0 ? k - 1 : null;
    flips++;
    push({
      step: 'flip',
      narration:
        k > 0
          ? `Point ${label(k)} back at prev, ${label(k - 1)}. The rest is safe in next.`
          : `Point ${label(0)} at prev, which is null: it will be the last node.`,
      panels: { list: panel(st, pointers(k - 1, k, after), k) },
      vars: vars(k - 1, k, after),
      ...(flips === 1 ? { keyMoment: { label: 'First arrow flipped' } } : {}),
    });

    push({
      step: 'advance',
      narration:
        after < n
          ? `Walk on: prev moves to ${label(k)}, curr to ${label(after)}.`
          : `Walk on: prev moves to ${label(k)}, curr to null.`,
      panels: { list: panel((j) => (j === after ? 'active' : 'default'), pointers(k, after, after), k) },
      vars: vars(k, after, after),
    });
  }

  const result: Json = [...values].reverse();
  push({
    step: 'return',
    narration:
      n === 0
        ? 'curr is null, so the loop never runs. Return prev, which is null.'
        : `curr is null: ${plural(flips, 'arrow', 'arrows')} flipped. Return prev, ${label(n - 1)}, the new head.`,
    panels: {
      list: panel((j) => (j === n - 1 ? 'found' : 'default'), n === 0 ? pointers(-1, 0) : pointers(n - 1, n, n), n - 1),
    },
    vars: n === 0 ? vars(null, null) : vars(n - 1, null, null),
    keyMoment: { label: 'New head' },
    result,
  });
  return frames;
};
