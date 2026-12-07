/**
 * Reverse Linked List · recursive. Signature "dive to the end, flip on the way back" (§9 P06, VS-43): panels `list`
 * and `calls`. Calls push down to the tail; on each return `head.next.next = head` flips an arrow and the frame
 * pops with its return value (shown one step before the pop). Counter: calls. Ends on "Same answer, more work",
 * comparing call depth with the iterative approach's single frame (D-025).
 */
import type { CallFrame, CallStackViewState } from '../../engine/schemas/calls';
import type { ListPointer } from '../../engine/schemas/list';
import type { Frame, Json, Tracer, VisualState } from '../../engine/types';
import { asReverse, headNames, listPanel, nodeLabel, plural } from './model';

export const RECURSIVE_COUNTER = 'calls';
const FN = 'reverseList';

export const traceRecursive: Tracer = (input, options) => {
  const { head: values } = asReverse(input);
  const names = headNames(options?.names, values);
  const n = values.length;
  const frames: Frame[] = [];
  const next: Array<number | null> = values.map((_, k) => (k + 1 < n ? k + 1 : null));
  /** Positions of the heads of the open calls, bottom → top (−1 = a call on null). */
  const stack: number[] = [];
  let calls = 0;
  let deepest = 0;

  const label = (k: number) => nodeLabel(values[k] as number, names[k]);
  const valueAt = (k: number | null): Json => (k === null || k < 0 || k >= n ? null : (values[k] as number));
  const callArg = (k: number) => (k < 0 || k >= n ? 'null' : String(values[k]));
  const callsPanel = (returns?: string): CallStackViewState => ({
    kind: 'calls',
    frames: stack.map((k, d): CallFrame => {
      const top = d === stack.length - 1;
      const frame: CallFrame = { id: `c${d}`, fn: FN, args: callArg(k), state: top ? 'active' : 'default' };
      const name = k >= 0 ? names[k] : undefined;
      if (name) frame.note = name;
      if (top && returns !== undefined) frame.returns = returns;
      return frame;
    }),
  });
  const pointers = (head: number, newHead?: number): ListPointer[] => [
    { name: 'head', index: head < 0 ? n : head, primary: true },
    ...(newHead === undefined ? [] : [{ name: 'newHead', index: newHead }]),
  ];
  const states =
    (head: number, newHead?: number) =>
    (k: number): VisualState =>
      k === newHead ? 'found' : k === head ? 'active' : 'default';
  const vars = (head: number, newHead?: number): Frame['vars'] => [
    ['head', valueAt(head)],
    ['newHead', newHead === undefined ? '—' : valueAt(newHead)],
  ];
  const listAt = (head: number, newHead?: number) =>
    listPanel(values, next, states(head, newHead), names, { pointers: pointers(head, newHead) });
  const push = (f: Omit<Frame, 'counter'>) =>
    frames.push({ ...f, counter: { label: RECURSIVE_COUNTER, value: calls } });
  const call = (k: number) => {
    stack.push(k);
    calls++;
    deepest = Math.max(deepest, stack.length);
  };

  call(n === 0 ? -1 : 0);
  push({
    step: 'init',
    narration: n === 0 ? `Call ${FN} on head, which is null.` : `Call ${FN} on the head, ${label(0)}.`,
    panels: { list: listAt(n === 0 ? -1 : 0), calls: callsPanel() },
    vars: vars(n === 0 ? -1 : 0),
  });

  // Dive: every node with a next node calls on the rest first.
  for (let d = 0; d < n - 1; d++) {
    call(d + 1);
    push({
      step: 'call',
      narration: `${label(d)} has a next node, so first reverse the rest, starting at ${label(d + 1)}.`,
      panels: { list: listAt(d + 1), calls: callsPanel() },
      vars: vars(d + 1),
    });
  }

  const tail = n - 1;
  push({
    step: 'base',
    narration:
      n === 0
        ? 'head is null: there is nothing to reverse. Return null.'
        : `${label(tail)} has no next node: it is the tail. Return it as the new head.`,
    panels: { list: listAt(tail, n === 0 ? undefined : tail), calls: callsPanel(callArg(tail)) },
    vars: vars(tail),
    ...(n > 0 ? { keyMoment: { label: 'Reached the tail' } } : {}),
  });

  // Unwind: each call hangs its node behind the reversed rest, then passes newHead up.
  let unwound = 0;
  for (let d = n - 2; d >= 0; d--) {
    stack.pop();
    next[d + 1] = d;
    next[d] = null;
    unwound++;
    push({
      step: 'flip',
      narration: `Back in ${FN}(${values[d]}): point ${label(d + 1)} back at ${label(d)}, then cut ${label(d)}'s old arrow.`,
      panels: { list: listAt(d, tail), calls: callsPanel() },
      vars: vars(d, tail),
      ...(unwound === 1 ? { keyMoment: { label: 'Unwinding' } } : {}),
    });
    if (d > 0) {
      push({
        step: 'return-up',
        narration: `This call is done: pass newHead = ${label(tail)} up unchanged.`,
        panels: { list: listAt(d, tail), calls: callsPanel(callArg(tail)) },
        vars: vars(d, tail),
      });
    }
  }

  const head = n === 0 ? -1 : 0;
  const depth = Math.max(1, deepest);
  const result: Json = [...values].reverse();
  push({
    step: 'return',
    narration:
      n === 0
        ? `Return null, the empty list. The stack was ${plural(depth, 'call', 'calls')} deep.`
        : `Return ${label(tail)}: the same reversed list, but the stack grew ${plural(depth, 'call', 'calls')} deep.`,
    panels: { list: listAt(head, n === 0 ? undefined : tail), calls: callsPanel(callArg(tail)) },
    vars: vars(head, n === 0 ? undefined : tail),
    keyMoment: { label: 'Same answer, more work' },
    compare: {
      mine: depth,
      optimal: 1,
      mineLabel: `Recursive · ${plural(depth, 'call', 'calls')} deep`,
      optimalLabel: 'Iterative · 1 call deep',
    },
    result,
  });
  return frames;
};
