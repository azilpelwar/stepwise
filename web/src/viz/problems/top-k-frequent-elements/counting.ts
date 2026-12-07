/**
 * The counting phase both approaches share (§9 P13 "Counting: each value `fly`s into its count row (`value`
 * increments)"): one `count` frame per number. Each tracer supplies its own extra panels and vars.
 */
import type { Frame, PanelState, VisualState } from '../../engine/types';
import { countPanel, nameOf, numsPanel, tagName, times } from './model';

export type CountingContext = {
  nums: readonly number[];
  names: ReadonlyArray<string | undefined>;
  count: Map<number, number>;
  /** The approach's other panels at this point (heap, buckets). */
  extraPanels: () => Record<string, PanelState>;
  vars: (num?: number) => Frame['vars'];
  push: (f: Omit<Frame, 'counter'>) => void;
};

export function pushCountFrames({ nums, names, count, extraPanels, vars, push }: CountingContext): void {
  const named = (v: number) => nameOf(nums, names, v);
  nums.forEach((num, i) => {
    const c = (count.get(num) ?? 0) + 1;
    count.set(num, c);
    const st = (x: number): VisualState => (x < i ? 'done' : x === i ? 'active' : 'default');
    push({
      step: 'count',
      narration:
        c === 1
          ? `${num}${tagName(names[i])} is new: count it once.`
          : `${num}${tagName(names[i])} again: it has now appeared ${times(c)}.`,
      panels: {
        nums: numsPanel(nums, st, names),
        count: countPanel(count, (v) => (v === num ? (c === 1 ? 'new' : 'active') : 'default'), named),
        ...extraPanels(),
      },
      vars: vars(num),
      effects: [
        {
          kind: 'fly',
          from: { panel: 'nums', id: String(i) },
          to: { panel: 'count', id: String(num) },
          label: String(num),
        },
      ],
    });
  });
}
