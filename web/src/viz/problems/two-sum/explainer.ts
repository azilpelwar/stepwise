/**
 * Two Sum explainer (FR-14, FR-15, §9 P01): what, never how. Reproduces the prototype's `explain()`:
 * Input (cells stagger in with names; then the target badge) → Goal (cells `compare`, badge emphasized,
 * "? + ? = 13") → Answer (the pair `found` with an arc "8 + 5 = 13"; then the output card) → Watch out
 * (a `rejected` self-loop "same position").
 */
import type { ArrayArc } from '../../engine/schemas/array';
import type { VisualState } from '../../engine/types';
import type { ProblemExplainer, ProblemExplainerFrame } from '../types';
import { asTwoSum, firstPair, numsNames, numsPanel, par } from './model';

export const explainTwoSum: ProblemExplainer = ({ input, scenario, watchOut }) => {
  const { nums, target } = asTwoSum(input);
  const names = numsNames(scenario?.names, nums);
  const meaning = (field: string) => scenario?.mapping.find(([from]) => from === field)?.[1];
  const [a, b] = firstPair(nums, target) ?? [0, Math.min(1, nums.length - 1)];
  // Watch out: a value that would pair with itself, else the second answer position.
  const twiceAt = nums.findIndex((v) => 2 * v === target);
  const w = twiceAt >= 0 ? twiceAt : b;
  const cells = (state: (k: number) => VisualState, arcs: ArrayArc[] = []) => ({
    nums: numsPanel(nums, state, names, { arcs }),
  });
  const pairState = (k: number): VisualState => (k === a || k === b ? 'found' : 'done');
  const arc = { from: a, to: b, label: `${nums[a]} + ${par(nums[b]!)} = ${target}`, state: 'found' as const };
  const badge = { label: 'target', value: target };
  const numsMeaning = meaning('nums');
  const targetMeaning = meaning('target');
  const na = names[a];
  const nb = names[b];

  const frames: ProblemExplainerFrame[] = [
    {
      chapter: 'input',
      narration: numsMeaning
        ? `nums holds the ${numsMeaning}, one per position, starting at 0.`
        : `nums is a list of ${nums.length} numbers. Each has a position, starting at 0.`,
      panels: cells(() => 'default'),
      enter: true,
      goal: '',
    },
    {
      chapter: 'input',
      narration: targetMeaning ? `target is ${target}: the ${targetMeaning}.` : `target is ${target}.`,
      panels: cells(() => 'default'),
      badge,
      goal: '',
    },
    {
      chapter: 'goal',
      narration: scenario?.narration.goal ?? `Find two different positions whose values add up to ${target}.`,
      panels: cells(() => 'compare'),
      badge: { ...badge, emphasized: true },
      goal: `? + ? = ${target}`,
    },
    // Without a watchOut the Answer chapter gets one more beat (FR-14's 6-frame minimum): the pair turns `found`
    // first, then the arc draws, then the output card rises (§9 P01).
    ...(watchOut
      ? []
      : [
          {
            chapter: 'answer' as const,
            narration:
              na && nb
                ? `These two: ${na} (${nums[a]}) and ${nb} (${nums[b]}).`
                : `These two: nums[${a}] = ${nums[a]} and nums[${b}] = ${nums[b]}.`,
            panels: cells(pairState),
            badge,
            goal: '',
          },
        ]),
    {
      chapter: 'answer',
      narration:
        na && nb
          ? `${na} (${nums[a]}) + ${nb} (${nums[b]}) = ${target}.`
          : `nums[${a}] + nums[${b}] = ${nums[a]} + ${par(nums[b]!)} = ${target}.`,
      panels: cells(pairState, [arc]),
      badge,
      goal: '',
    },
    {
      chapter: 'answer',
      narration: scenario?.narration.answer ?? `Return their positions, [${a}, ${b}]. Either order is accepted.`,
      panels: cells(pairState, [arc]),
      badge,
      output: [a, b],
      goal: '',
    },
  ];

  if (watchOut) {
    const v = nums[w];
    frames.push({
      chapter: 'watch-out',
      narration:
        scenario?.narration.watchOut ??
        (twiceAt >= 0
          ? `${v} + ${par(v!)} = ${target}, but that uses position ${w} twice. Not allowed.`
          : `A position can't pair with itself: nums[${w}] + nums[${w}] is not allowed.`),
      panels: cells(
        (k) => (k === w ? 'rejected' : pairState(k)),
        [{ from: w, to: w, label: `${v} + ${par(v!)}: same position`, state: 'rejected' }],
      ),
      badge,
      output: [a, b],
      goal: '',
    });
  }
  return frames;
};
