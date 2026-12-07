/**
 * Top K Frequent explainer (FR-14, FR-15, §9 P13): what, never how. Input: the values enter with scenario names;
 * equal values group up and stack into one column per value (`groups`, BucketView columns); then the `k` badge.
 * Goal: "Return the k values that appear most often." Answer: the k tallest columns turn `found`; then the output
 * card. Watch out: the same answer in another order, "Any order is fine; the answer is unique."
 */
import type { BucketViewState } from '../../engine/schemas/bucket';
import type { VisualState } from '../../engine/types';
import type { ProblemExplainer, ProblemExplainerFrame } from '../types';
import { asTopK, countValues, listText, nameOf, numsNames, numsPanel, times } from './model';

const MAX = 140;
/** The first text that fits the narration limit. */
const fit = (...texts: string[]): string => texts.find((t) => [...t].length <= MAX) ?? (texts.at(-1) as string);

export const explainTopK: ProblemExplainer = ({ input, scenario, watchOut }) => {
  const { nums, k } = asTopK(input);
  const names = numsNames(scenario?.names, nums);
  const named = (v: number) => nameOf(nums, names, v);
  const meaning = (field: string) => scenario?.mapping.find(([from]) => from === field)?.[1];
  const count = countValues(nums);
  // Most frequent first; ties by value (the top k is unique for valid input).
  const ranked = [...count].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([v]) => v);
  const top = ranked.slice(0, Math.max(0, k));

  const groups = (
    state: (v: number) => VisualState,
    bin: (v: number) => VisualState = () => 'default',
  ): BucketViewState => ({
    kind: 'bucket',
    orient: 'columns',
    bins: [...count].map(([v, c]) => ({
      id: String(v),
      label: `×${c}`,
      state: bin(v),
      items: nums.flatMap((x, i) => {
        if (x !== v) return [];
        const name = names[i];
        return [
          name ? { id: String(i), value: x, state: state(v), name } : { id: String(i), value: x, state: state(v) },
        ];
      }),
    })),
    pointers: [],
  });
  const isTop = (v: number): VisualState => (top.includes(v) ? 'found' : 'done');
  const panels = (state: (v: number) => VisualState, bin?: (v: number) => VisualState) => ({
    nums: numsPanel(nums, (i) => state(nums[i] as number), names),
    groups: groups(state, bin),
  });
  const badge = { label: 'k', value: k };
  const numsMeaning = meaning('nums');
  const kMeaning = meaning('k');
  const describe = (v: number) => `${v}${named(v) ? ` ${named(v)}` : ''} ${times(count.get(v) ?? 0)}`;
  const tally = ranked.map(describe);

  const frames: ProblemExplainerFrame[] = [
    {
      chapter: 'input',
      narration: numsMeaning
        ? `nums holds the ${numsMeaning}: ${nums.length} in all.`
        : `nums is a list of ${nums.length} numbers; a value may appear more than once.`,
      panels: panels(() => 'default'),
      enter: true,
      goal: '',
    },
    {
      chapter: 'input',
      narration: fit(
        `Equal values stack into one column each: ${tally.join(', ')}.`,
        `Equal values stack into one column each: ${tally.slice(0, 3).join(', ')}, …`,
        'Equal values stack into one column each, as tall as the value is frequent.',
      ),
      panels: panels(
        () => 'default',
        () => 'range',
      ),
      goal: '',
    },
    {
      chapter: 'input',
      narration: kMeaning ? `k is ${k}: ${kMeaning}.` : `k is ${k}.`,
      panels: panels(() => 'default'),
      badge,
      goal: '',
    },
    {
      chapter: 'goal',
      narration: scenario?.narration.goal ?? 'Return the k values that appear most often.',
      panels: panels(() => 'compare'),
      badge: { ...badge, emphasized: true },
      goal: `the ${k} tallest columns`,
    },
    {
      chapter: 'answer',
      narration: fit(
        `The ${k} tallest: ${top.map(describe).join(', ')}.`,
        `The ${k} tallest columns: ${listText(top)}.`,
        `The ${k} tallest columns are the answer.`,
      ),
      panels: panels(isTop, isTop),
      badge,
      goal: '',
    },
    {
      chapter: 'answer',
      narration:
        scenario?.narration.answer ??
        fit(
          `Return their values, ${listText(top)}. Any order is accepted.`,
          'Return their values. Any order is accepted.',
        ),
      panels: panels(isTop, isTop),
      badge,
      output: top,
      goal: '',
    },
  ];

  if (watchOut) {
    frames.push({
      chapter: 'watch-out',
      narration: scenario?.narration.watchOut ?? 'Any order is fine; the answer is unique.',
      panels: panels(isTop, isTop),
      badge,
      output: [...top].reverse(),
      goal: '',
    });
  }
  return frames;
};
