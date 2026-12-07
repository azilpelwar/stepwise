/**
 * Search in Rotated Sorted Array explainer (FR-14, FR-15, §9 P05): what, never how.
 * Input: cells enter; a faint step shape shows the ascending runs with the rotation point marked (ArrayView `runs`,
 * set in the explainer layout); then the `target` badge. Goal: "Find the position of the target, or −1."
 * Answer: the target cell turns `found`, then the output index. Watch out: the one drop, as a `rejected` arc.
 */
import type { ArrayArc } from '../../engine/schemas/array';
import type { VisualState } from '../../engine/types';
import type { ProblemExplainer, ProblemExplainerFrame } from '../types';
import { asSearch, numsPanel, plural, rotationPoint, show } from './model';

export const GOAL_TEXT = 'Find the position of the target, or −1.';
export const WATCH_OUT_TEXT = 'The values are distinct and were sorted, then rotated once.';

export const explainSearch: ProblemExplainer = ({ input, expected, scenario, watchOut }) => {
  const { nums, target } = asSearch(input);
  const n = nums.length;
  const r = rotationPoint(nums);
  const answer = typeof expected === 'number' ? expected : nums.indexOf(target);
  const meaning = (field: string) => scenario?.mapping.find(([from]) => from === field)?.[1];
  const cells = (state: (k: number) => VisualState, arcs: ArrayArc[] = []) => ({
    nums: numsPanel(nums, state, { arcs }),
  });
  const answerState = (k: number): VisualState => (k === answer ? 'found' : 'done');
  const badge = { label: 'target', value: target };
  const numsMeaning = meaning('nums');
  const targetMeaning = meaning('target');

  const runs =
    n === 1
      ? 'One value is a single run: sorted, and rotated zero times.'
      : r > 0
        ? `They climb from ${nums[0]} to ${nums[r - 1]}, then restart at ${nums[r]}: two rising runs, split at index ${r}.`
        : `They climb from ${nums[0]} to ${nums[n - 1]} in one run: rotated zero times.`;

  const frames: ProblemExplainerFrame[] = [
    {
      chapter: 'input',
      narration: numsMeaning
        ? `nums holds the ${numsMeaning}: ${plural(n, 'distinct value', 'distinct values')}, positions from 0.`
        : `nums holds ${plural(n, 'distinct value', 'distinct values')}, sorted and then rotated. Positions start at 0.`,
      panels: cells(() => 'default'),
      enter: true,
      goal: '',
    },
    { chapter: 'input', narration: runs, panels: cells(() => 'default'), goal: '' },
    {
      chapter: 'input',
      narration: targetMeaning ? `target is ${target}: ${targetMeaning}.` : `target is ${target}.`,
      panels: cells(() => 'default'),
      badge,
      goal: '',
    },
    {
      chapter: 'goal',
      narration: scenario?.narration.goal ?? GOAL_TEXT,
      panels: cells(() => 'compare'),
      badge: { ...badge, emphasized: true },
      goal: `position of ${target}, or −1`,
    },
    {
      chapter: 'answer',
      narration:
        answer >= 0 ? `nums[${answer}] = ${target}: the target is at position ${answer}.` : `${target} is not in nums.`,
      panels: cells(answerState),
      badge,
      goal: '',
    },
    {
      chapter: 'answer',
      narration: scenario?.narration.answer ?? (answer >= 0 ? `Return ${answer}.` : `Return ${show(-1)}.`),
      panels: cells(answerState),
      badge,
      output: answer,
      goal: '',
    },
  ];

  if (watchOut) {
    const arc: ArrayArc =
      n <= 1 || r === 0
        ? {
            from: 0,
            to: Math.max(0, n - 1),
            label: n <= 1 ? 'one value: no drop' : 'no drop: rotated 0 times',
            state: 'rejected',
          }
        : { from: r - 1, to: r, label: `${nums[r - 1]} → ${nums[r]}: the only drop`, state: 'rejected' };
    frames.push({
      chapter: 'watch-out',
      narration: scenario?.narration.watchOut ?? WATCH_OUT_TEXT,
      panels: cells(answerState, n > 0 ? [arc] : []),
      badge,
      output: answer,
      goal: '',
    });
  }
  return frames;
};
