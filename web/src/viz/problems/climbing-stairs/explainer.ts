/**
 * Climbing Stairs explainer (FR-14, FR-15, §9 P10): what, never how.
 * Input: the staircase of n steps rises in, then the `n` badge. Goal: the top step is the target, "1s and 2s that add
 * up to n". Answer: for small n each sequence draws as a path of hops; then the output card (the count). Watch out:
 * 1 + 2 and 2 + 1 drawn side by side as two different paths.
 */
import type { DPPath } from '../../engine/schemas/dp';
import type { VisualState } from '../../engine/types';
import type { ProblemExplainer, ProblemExplainerFrame } from '../types';
import { asStairs, climbSequences, stairsPanel, stepId, visitedSteps } from './model';

/** Show every sequence up to this many; above it, the first few and a count. */
const SHOW_ALL = 8;
const SHOW_SOME = 4;

const pathOf = (seq: readonly number[], state: DPPath['state']): DPPath => ({
  cells: visitedSteps(seq).map(stepId),
  state,
  label: seq.join(' + '),
});

export const explainClimbingStairs: ProblemExplainer = ({ input, scenario, watchOut }) => {
  const { n } = asStairs(input);
  const seqs = climbSequences(n);
  const total = seqs.length;
  const meaning = scenario?.mapping.find(([from]) => from === 'n')?.[1];
  const stairs = (state: (i: number) => VisualState, paths: DPPath[] = []) => ({
    stairs: stairsPanel(n, () => null, state, { paths }),
  });
  const plain = () => 'default' as VisualState;
  const top =
    (s: VisualState) =>
    (i: number): VisualState =>
      i === n ? s : 'default';
  const badge = { label: 'n', value: n };

  const frames: ProblemExplainerFrame[] = [
    {
      chapter: 'input',
      narration: `A staircase with ${n} ${n === 1 ? 'step' : 'steps'} above the ground. Each move climbs 1 step or 2 steps.`,
      panels: stairs(plain),
      enter: true,
      goal: '',
    },
    {
      chapter: 'input',
      narration: meaning ? `n is ${n}: the ${meaning}.` : `n is ${n}: the top step.`,
      panels: stairs(top('compare')),
      badge,
      goal: '',
    },
    {
      chapter: 'goal',
      narration:
        scenario?.narration.goal ?? 'Count the different sequences of 1-step and 2-step moves that reach the top.',
      panels: stairs(top('compare')),
      badge: { ...badge, emphasized: true },
      goal: `1s and 2s that add up to ${n}`,
    },
  ];

  const shown = total <= SHOW_ALL ? seqs : seqs.slice(0, SHOW_SOME);
  shown.forEach((seq, k) => {
    frames.push({
      chapter: 'answer',
      narration: `Way ${k + 1} of ${total}: ${seq.join(' + ')} = ${n}.`,
      panels: stairs(top('found'), [pathOf(seq, 'found')]),
      badge,
      goal: '',
    });
  });

  const more = total - shown.length;
  frames.push({
    chapter: 'answer',
    narration:
      scenario?.narration.answer ??
      (more > 0
        ? `…and ${more} more like these: ${total} ways in all. Return ${total}.`
        : `${total} ${total === 1 ? 'way' : 'ways'} in all. Return ${total}.`),
    panels: stairs(top('found')),
    badge,
    output: total,
    goal: '',
  });

  // Without a watchOut, n = 1 would end at 5 frames (FR-14 needs 6): the Answer chapter then opens on the top step
  // alone before its one path draws (§9 P10).
  if (!watchOut && frames.length < 6) {
    frames.splice(3, 0, {
      chapter: 'answer',
      narration:
        n === 1
          ? 'The top is one step up, so a single 1-step move is the only fit.'
          : `Each way is a list of moves from the ground to step ${n}.`,
      panels: stairs(top('found')),
      badge,
      goal: '',
    });
  }

  if (watchOut) {
    // Two orders of the same moves: 1 + 2 and 2 + 1 (or 1 + 1 and 2 on two steps).
    const pair: number[][] =
      n >= 3
        ? [
            [1, 2],
            [2, 1],
          ]
        : n === 2
          ? [[1, 1], [2]]
          : [];
    frames.push({
      chapter: 'watch-out',
      narration: scenario?.narration.watchOut ?? 'Order matters: 1+2 and 2+1 are different ways.',
      panels: stairs(
        top('found'),
        pair.map((seq, k) => pathOf(seq, k === 0 ? 'found' : 'compare')),
      ),
      badge,
      output: total,
      goal: '',
    });
  }
  return frames;
};
