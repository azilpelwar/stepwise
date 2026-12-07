/**
 * Climbing Stairs · bottom-up (default). Signature "each step is the sum of the two below" (§9 P10, VS-42): panel
 * `stairs` (DPTableView drawn as a staircase). Two dependency arrows from steps i − 1 and i − 2 curve into step i,
 * which `fill`s with their sum; the rolling variables `a` and `b` are pointer tags that `move` up a step each turn.
 */
import type { DPArrow, DPTag } from '../../engine/schemas/dp';
import type { Frame, Tracer, VisualState } from '../../engine/types';
import { asStairs, plural, stairsPanel, stepId } from './model';

export const BOTTOM_UP_COUNTER = 'steps filled';

export const traceBottomUp: Tracer = (input) => {
  const { n } = asStairs(input);
  const frames: Frame[] = [];
  const ways: Array<number | null> = Array.from({ length: n + 1 }, (_, i) => (i <= 1 ? 1 : null));
  let filled = 0;
  let a = 1;
  let b = 1;
  // The rule repeats: the key moment marks its second use (its first when there is only one).
  const keyAt = Math.min(3, n);

  const vars = (i?: number, w?: number): Frame['vars'] => [
    ['n', n],
    ['i', i ?? '—'],
    ['a', a],
    ['b', b],
    ['ways', w ?? '—'],
  ];
  const tags = (ai: number, bi: number): DPTag[] => [
    { name: 'a', col: ai },
    { name: 'b', col: bi, primary: true },
  ];
  const push = (f: Omit<Frame, 'counter'>) =>
    frames.push({ ...f, counter: { label: BOTTOM_UP_COUNTER, value: filled } });
  const panel = (state: (s: number) => VisualState, t: DPTag[], arrows: DPArrow[] = []) =>
    stairsPanel(n, (s) => ways[s] ?? null, state, { tags: t, arrows });

  push({
    step: 'init',
    narration: 'One way to stand on the ground, one way to reach step 1: a = 1, b = 1.',
    panels: { stairs: panel((s) => (s <= 1 ? 'new' : 'default'), tags(0, Math.min(1, n))) },
    vars: vars(),
  });

  for (let i = 2; i <= n; i++) {
    const below = (s: number): VisualState => (s < i - 2 ? 'done' : s < i ? 'compare' : 'default');
    push({
      step: 'loop',
      narration: `Step ${i}: the last move came from step ${i - 1} (a 1-step) or step ${i - 2} (a 2-step).`,
      panels: { stairs: panel((s) => (s === i ? 'active' : below(s)), tags(i - 2, i - 1)) },
      vars: vars(i),
    });
    const w = a + b;
    ways[i] = w;
    filled++;
    push({
      step: 'combine',
      narration: `ways = a + b = ${a} + ${b} = ${w} ways to reach step ${i}.`,
      panels: {
        stairs: panel((s) => (s === i ? 'active' : below(s)), tags(i - 2, i - 1), [
          { from: stepId(i - 2), to: stepId(i), state: 'compare' },
          { from: stepId(i - 1), to: stepId(i), state: 'compare' },
        ]),
      },
      vars: vars(i, w),
      ...(i === keyAt ? { keyMoment: { label: 'Same rule every step' } } : {}),
    });
    a = b;
    b = w;
    push({
      step: 'shift',
      narration: `Roll up one step: a = ${a} (step ${i - 1}), b = ${b} (step ${i}).`,
      panels: { stairs: panel((s) => (s < i - 1 ? 'done' : s <= i ? 'range' : 'default'), tags(i - 1, i)) },
      vars: vars(i, w),
    });
  }

  push({
    step: 'return',
    narration: `b holds the top step: return ${b}. ${plural(filled, 'step', 'steps')} filled, two numbers kept.`,
    panels: { stairs: panel((s) => (s === n ? 'found' : 'done'), tags(Math.max(0, n - 1), n)) },
    vars: vars(),
    ...(n < 2 ? { keyMoment: { label: 'One step: nothing to fill' } } : {}),
    result: b,
  });
  return frames;
};
