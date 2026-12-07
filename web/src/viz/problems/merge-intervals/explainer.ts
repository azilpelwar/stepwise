/**
 * Merge Intervals explainer (FR-14, FR-15, §9 P12): what, never how. Input (bars drop onto the timeline in input
 * order) → Goal ("Combine every group of overlapping intervals.", bars `compare`; then one overlapping pair) →
 * Answer (merged bars `found` on the output lane; then the output list) → Watch out (touching intervals merge).
 */
import type { TimelineViewState } from '../../engine/schemas/timeline';
import type { VisualState } from '../../engine/types';
import type { ProblemExplainer, ProblemExplainerFrame } from '../types';
import {
  asIntervals,
  barsOf,
  fit,
  intervalNames,
  iv,
  ivList,
  mergeGroups,
  outputOf,
  plural,
  timelineAxis,
  timelinePanel,
  toJson,
  type Interval,
} from './model';

export const GOAL_LINE = 'Combine every group of overlapping intervals.';

/** First pair (i, j), i ≠ j: interval j starts inside interval i (or, with `touching`, exactly at its end); else null. */
function firstOverlap(intervals: readonly Interval[], touching: boolean): [number, number] | null {
  for (let i = 0; i < intervals.length; i++) {
    for (let j = 0; j < intervals.length; j++) {
      if (i === j) continue;
      const [a, b] = [intervals[i] as Interval, intervals[j] as Interval];
      if (touching ? a[1] === b[0] : a[0] <= b[0] && b[0] < a[1]) return [i, j];
    }
  }
  return null;
}

export const explainMergeIntervals: ProblemExplainer = ({ input, scenario, watchOut }) => {
  const intervals = asIntervals(input);
  const n = intervals.length;
  const names = intervalNames(scenario?.names, intervals);
  const axis = timelineAxis(intervals);
  const groups = mergeGroups(intervals);
  const merged = toJson(groups.map((g) => g.span));
  const groupOf = new Map<number, number>();
  groups.forEach((g, gi) => g.members.forEach((k) => groupOf.set(k, gi)));
  const meaning = scenario?.mapping.find(([from]) => from === 'intervals')?.[1];

  const panels = (state: (k: number) => VisualState, withOutput = false, sweep: TimelineViewState['sweep'] = null) => ({
    timeline: timelinePanel(axis, barsOf(intervals, state, names), withOutput ? outputOf(merged, () => 'found') : [], {
      sweep,
    }),
  });
  const overlap = firstOverlap(intervals, false) ?? firstOverlap(intervals, true);
  const first = intervals[0];

  const frames: ProblemExplainerFrame[] = [
    {
      chapter: 'input',
      narration: meaning
        ? fit(
            `intervals holds the ${meaning}: one bar per interval, in input order.`,
            `intervals holds the ${meaning}.`,
          )
        : `intervals is a list of ${plural(n, 'interval', 'intervals')}, each [start, end]: one bar per interval, in input order.`,
      panels: panels(() => 'default'),
      enter: true,
      goal: '',
    },
    {
      chapter: 'input',
      narration: first
        ? `The first one, ${iv(first)}, covers the number line from ${first[0]} to ${first[1]}.`
        : 'There are no intervals.',
      panels: panels((k) => (k === 0 ? 'active' : 'default')),
      goal: '',
    },
    {
      chapter: 'goal',
      narration:
        scenario?.narration.goal ?? fit(`${GOAL_LINE} Each group becomes one interval covering all of it.`, GOAL_LINE),
      panels: panels(() => 'compare'),
      goal: GOAL_LINE,
    },
    {
      chapter: 'goal',
      narration: overlap
        ? `For example, ${iv(intervals[overlap[0]] as Interval)} and ${iv(intervals[overlap[1]] as Interval)} share part of the line, so they belong together.`
        : n <= 1
          ? 'With a single interval there is nothing to combine.'
          : 'Here no two intervals share any point, so each one stays on its own.',
      panels: panels((k) => (overlap && (k === overlap[0] || k === overlap[1]) ? 'compare' : 'default')),
      goal: GOAL_LINE,
    },
    {
      chapter: 'answer',
      narration: fit(
        `${plural(n, 'interval', 'intervals')} become ${plural(merged.length, 'merged interval', 'merged intervals')} on the output lane: ${merged.map((m) => iv(m)).join(', ')}.`,
        `${plural(n, 'interval', 'intervals')} become ${plural(merged.length, 'merged interval', 'merged intervals')} on the output lane.`,
      ),
      panels: panels(() => 'done', true),
      goal: '',
    },
    {
      chapter: 'answer',
      narration:
        scenario?.narration.answer ??
        fit(
          `Return ${ivList(merged)}, in order of start.`,
          `Return the ${plural(merged.length, 'merged interval', 'merged intervals')}, in order of start.`,
        ),
      panels: panels(() => 'done', true),
      output: merged,
      goal: '',
    },
  ];

  if (watchOut) {
    const touch = firstOverlap(intervals, true);
    if (touch) {
      const [a, b] = [intervals[touch[0]] as Interval, intervals[touch[1]] as Interval];
      frames.push({
        chapter: 'watch-out',
        narration:
          scenario?.narration.watchOut ??
          `${iv(a)} ends at ${a[1]} where ${iv(b)} starts. Touching counts as overlapping, so they merge.`,
        panels: panels((k) => (k === touch[0] || k === touch[1] ? 'found' : 'done'), true, {
          at: a[1],
          label: 'touch',
        }),
        output: merged,
        goal: '',
      });
    } else {
      const g = groups[0];
      const end = g?.span[1] ?? axis.max;
      frames.push({
        chapter: 'watch-out',
        narration:
          scenario?.narration.watchOut ??
          (g
            ? `An interval starting exactly at ${end} would touch ${iv(g.span)} and still merge into it.`
            : 'Intervals that touch at an end point merge.'),
        panels: panels((k) => (groupOf.get(k) === 0 ? 'found' : 'done'), true, { at: end, label: 'touch' }),
        output: merged,
        goal: '',
      });
    }
  }
  return frames;
};
