/**
 * Course Schedule explainer (FR-14, FR-15, §9 P09): what, never how. Input (course nodes enter with scenario names
 * and the prerequisite arrows, `b → a` = b before a; then one pair read as an arrow) → Goal ("Can every course be
 * finished?") → Answer (a valid order as numbered badges, output true; or the cycle drawn `rejected`, output false)
 * → Watch out (a cycle `rejected`: the real one, or a hypothetical arrow that would close one, ignored by the layout
 * so nothing moves).
 */
import type { GraphEdgeState } from '../../engine/schemas/graph';
import type { VisualState } from '../../engine/types';
import type { ProblemExplainer, ProblemExplainerFrame } from '../types';
import {
  asCourses,
  cycleCore,
  graphPanel,
  label,
  oneCycle,
  plural,
  runKahn,
  short,
  type CoursesInput,
  type GraphExtras,
} from './model';

const WATCH_OUT = 'A cycle of prerequisites makes it impossible.';
const GOAL = 'Can every course be finished?';

/** The longest chain of arrows in an acyclic input (courses in arrow order), deterministic. */
function longestChain(c: CoursesInput, order: readonly number[]): number[] {
  const best = new Map<number, number[]>();
  for (const k of order) {
    let chain = [k];
    for (const [course, before] of c.prerequisites) {
      if (course !== k) continue;
      const via = best.get(before);
      if (via && via.length + 1 > chain.length) chain = [...via, k];
    }
    best.set(k, chain);
  }
  let out: number[] = [];
  for (const k of order) {
    const chain = best.get(k) ?? [];
    if (chain.length > out.length) out = chain;
  }
  return out;
}

export const explainCourses: ProblemExplainer = ({ input, expected, scenario, watchOut }) => {
  const c = asCourses(input);
  const names = scenario?.names;
  const n = c.numCourses;
  const m = c.prerequisites.length;
  const kahn = runKahn(c);
  const ok = kahn.left.length === 0;
  const core = cycleCore(c, kahn.left);
  const loop = oneCycle(c, core.courses);
  const meaning = scenario?.mapping.find(([from]) => from === 'numCourses')?.[1];
  const badge = { label: 'numCourses', value: n };
  const all = (s: VisualState) => () => s;
  const panel = (state: (k: number) => VisualState, extras: GraphExtras = {}) => graphPanel(c, names, state, extras);
  const first = c.prerequisites[0];
  const numbered = n === 1 ? 'numbered 0' : n === 2 ? 'numbered 0 and 1' : `numbered 0 to ${n - 1}`;

  const frames: ProblemExplainerFrame[] = [
    {
      chapter: 'input',
      narration: `numCourses = ${n}: ${meaning ? `${meaning}, ` : n === 1 ? 'one course, ' : 'courses '}${numbered}. ${
        m === 0 ? 'No arrows join them.' : `Each of the ${plural(m, 'arrow', 'arrows')} is a prerequisite.`
      }`,
      panels: { graph: panel(all('default')) },
      badge,
      enter: true,
      goal: '',
    },
    {
      chapter: 'input',
      narration: first
        ? `A pair [a, b] is an arrow b → a: take b before a. [${first[0]}, ${first[1]}] means ${label(names, first[1])} comes before ${label(names, first[0])}.`
        : 'prerequisites is empty: there are no arrows, so no course waits on another.',
      panels: {
        graph: panel((k) => (first && (k === first[0] || k === first[1]) ? 'compare' : 'default'), {
          edge: (i): GraphEdgeState['state'] => (i === 0 ? 'active' : 'default'),
        }),
      },
      badge,
      goal: '',
    },
    {
      chapter: 'goal',
      narration:
        scenario?.narration.goal ??
        'Is there an order that takes every course, each one only after all the courses it needs?',
      panels: { graph: panel(all('compare')) },
      badge: { ...badge, emphasized: true },
      goal: GOAL,
    },
  ];

  if (ok) {
    const place = new Map(kahn.order.map((k, i) => [k, i + 1]));
    const order = kahn.order.map((k) => short(names, k));
    frames.push({
      chapter: 'answer',
      narration:
        n === 1
          ? `${label(names, 0)} needs nothing, so it can be taken at once.`
          : m === 0
            ? `No arrows, so any order works: for example ${order.join(', then ')}.`
            : `One order works: ${order.join(', ')}. Every arrow points to a later course.`,
      panels: { graph: panel(all('found'), { badge: (k) => `#${place.get(k) ?? 0}`, edge: () => 'found' }) },
      badge,
      goal: '',
    });
  } else {
    const ring = loop.map((k) => short(names, k));
    frames.push({
      chapter: 'answer',
      narration: `${[...ring, ring[0]].join(' → ')} is a loop: each of these waits on another, so none of them can go first.`,
      panels: {
        graph: panel((k) => (core.courses.has(k) ? 'rejected' : kahn.order.includes(k) ? 'found' : 'default'), {
          edge: (i) => (core.edges.has(i) ? 'rejected' : 'default'),
        }),
      },
      badge,
      goal: 'no course in the loop can go first',
    });
  }
  frames.push({
    chapter: 'answer',
    narration:
      scenario?.narration.answer ??
      (ok ? 'Every course fits in an order: return true.' : 'The cycle blocks its courses forever: return false.'),
    panels: { graph: frames[frames.length - 1]!.panels.graph! },
    badge,
    output: expected,
    goal: '',
  });

  // Without a watchOut the Answer chapter gets one more beat (FR-14's 6-frame minimum): first what can be taken, then
  // the numbered order or the cycle, then the output (§9 P09).
  if (!watchOut) {
    const taken = kahn.order.length;
    frames.splice(3, 0, {
      chapter: 'answer',
      narration: ok
        ? n === 1
          ? `${label(names, 0)} is the only course.`
          : m === 0
            ? 'No course waits on another.'
            : 'No chain of arrows ever leads back to where it started.'
        : taken === 0
          ? 'No course can go first: every one of them waits on another.'
          : `${plural(taken, 'course', 'courses')} can be taken, but ${plural(kahn.left.length, 'course waits', 'courses wait')} on a loop.`,
      panels: {
        graph: panel(ok ? all('done') : (k) => (kahn.order.includes(k) ? 'found' : 'default')),
      },
      badge,
      goal: '',
    });
  }

  if (watchOut) {
    const text = scenario?.narration.watchOut ?? (watchOut || WATCH_OUT);
    if (!ok) {
      frames.push({
        chapter: 'watch-out',
        narration: text,
        panels: {
          graph: panel((k) => (core.courses.has(k) ? 'rejected' : 'default'), {
            edge: (i) => (core.edges.has(i) ? 'rejected' : 'default'),
          }),
        },
        badge,
        output: expected,
        goal: 'a cycle: no course can go first',
      });
    } else {
      // One more arrow would close a loop: back from the end of the longest chain to its start.
      const chain = longestChain(c, kahn.order);
      const extra =
        chain.length >= 2
          ? [{ before: chain[chain.length - 1] as number, course: chain[0] as number, label: 'if added' }]
          : n >= 2
            ? [
                { before: 0, course: 1, label: 'if added' },
                { before: 1, course: 0 },
              ]
            : [{ before: 0, course: 0, label: 'if added' }];
      const inLoop = new Set(chain.length >= 2 ? chain : n >= 2 ? [0, 1] : [0]);
      const chainEdges = new Set<number>();
      for (let k = 1; k < chain.length; k++) {
        const i = c.prerequisites.findIndex(([a, b]) => b === chain[k - 1] && a === chain[k]);
        if (i >= 0) chainEdges.add(i);
      }
      frames.push({
        chapter: 'watch-out',
        narration: text,
        panels: {
          graph: panel((k) => (inLoop.has(k) ? 'rejected' : 'default'), {
            edge: (i) => (chainEdges.has(i) ? 'rejected' : 'default'),
            extra,
          }),
        },
        badge,
        output: expected,
        goal:
          chain.length >= 2
            ? 'one more arrow would close a loop'
            : n >= 2
              ? 'arrows in a loop block both'
              : 'a course that needs itself',
      });
    }
  }
  return frames;
};
