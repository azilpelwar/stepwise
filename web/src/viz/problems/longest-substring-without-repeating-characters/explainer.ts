/**
 * Longest Substring Without Repeating Characters explainer (FR-14, FR-15, §9 P04): what, never how. Input: the
 * characters enter with scenario names, then the repeated ones are marked. Goal: every character `compare`, "the
 * longest stretch of consecutive characters with no repeats". Answer: the stretch gets a `found` band, the character
 * that would repeat next to it is `rejected`, and the output is its length. Watch out: a pick of distinct characters
 * that skips some is `rejected` ("must be consecutive").
 */
import type { StringArc } from '../../engine/schemas/string';
import type { VisualState } from '../../engine/types';
import type { ProblemExplainer, ProblemExplainerFrame } from '../types';
import { asText, firstOccurrences, longestRun, plural, quote, textNames, textPanel } from './model';

/** Watch-out string when the example's own distinct characters already sit side by side ("abc", "aab…"). */
export const SKIP_DEMO = 'abac';
const GOAL = 'longest consecutive run, no repeats';

/** `"b" 3 times` / `"x" 2 times, "y" 2 times`. */
function repeatsText(s: string): string {
  const counts = new Map<string, number>();
  for (const c of s) counts.set(c, (counts.get(c) ?? 0) + 1);
  return [...counts]
    .filter(([, n]) => n > 1)
    .map(([c, n]) => `${quote(c)} ${n} times`)
    .join(', ');
}

/** A pick of distinct characters that skips some: the first copy of each, or SKIP_DEMO's when that is consecutive. */
function skippingPick(s: string): { text: string; picked: number[]; own: boolean } {
  const own = firstOccurrences(s);
  if (own.length > 1 && own.at(-1)! - own[0]! + 1 > own.length) return { text: s, picked: own, own: true };
  return { text: SKIP_DEMO, picked: firstOccurrences(SKIP_DEMO), own: false };
}

export const explainLongestRun: ProblemExplainer = ({ input, scenario, watchOut }) => {
  const s = asText(input);
  const n = s.length;
  const names = textNames(scenario?.names, s);
  const meaning = scenario?.mapping.find(([from]) => from === 's')?.[1];
  const run = longestRun(s);
  const len = run ? run.to - run.from + 1 : 0;
  const inRun = (k: number) => !!run && k >= run.from && k <= run.to;
  const frames: ProblemExplainerFrame[] = [];
  const panel = (state: (k: number) => VisualState, extras: Parameters<typeof textPanel>[3] = {}) => ({
    s: textPanel(s, names, state, extras),
  });
  const runBand = run ? [{ from: run.from, to: run.to, state: 'found' as const }] : [];

  frames.push({
    chapter: 'input',
    narration:
      n === 0
        ? 's is empty: there are no characters at all.'
        : meaning
          ? `s holds ${meaning}: ${plural(n, 'character', 'characters')}.`
          : `s is a string of ${plural(n, 'letter', 'letters')}, each at an index starting at 0.`,
    panels: panel(() => 'default'),
    enter: true,
    goal: '',
  });

  const repeats = repeatsText(s);
  const counts = new Map<string, number>();
  for (const c of s) counts.set(c, (counts.get(c) ?? 0) + 1);
  frames.push({
    chapter: 'input',
    narration:
      n === 0
        ? 'With no characters, nothing can repeat.'
        : repeats
          ? `Some characters repeat: ${repeats}.`
          : 'No character appears twice in s.',
    panels: panel((k) => ((counts.get(s[k]!) ?? 0) > 1 ? 'range' : 'default')),
    goal: '',
  });

  frames.push({
    chapter: 'goal',
    narration: scenario?.narration.goal ?? 'Find the longest stretch of consecutive characters with no repeats.',
    panels: panel(() => 'compare'),
    goal: GOAL,
  });

  if (!run) {
    frames.push({
      chapter: 'answer',
      narration: 'There are no characters, so there is no stretch to mark.',
      panels: panel(() => 'default'),
      goal: '',
    });
  } else {
    const text = quote(s.slice(run.from, run.to + 1));
    frames.push({
      chapter: 'answer',
      narration:
        run.from === run.to
          ? `${text} at ${run.from} has no repeats.`
          : `${text}, from ${run.from} to ${run.to}, has no repeats.`,
      panels: panel((k) => (inRun(k) ? 'found' : 'default'), { ranges: runBand }),
      goal: '',
    });
    // Why it can't grow: the character just after (or before) it repeats one inside it.
    const next = run.to + 1 < n ? run.to + 1 : run.from - 1 >= 0 ? run.from - 1 : null;
    if (next === null) {
      frames.push({
        chapter: 'answer',
        narration: `It already covers all of s: there is nothing left to add.`,
        panels: panel((k) => (inRun(k) ? 'found' : 'default'), { ranges: runBand }),
        goal: '',
      });
    } else {
      const copy = s.slice(run.from, run.to + 1).indexOf(s[next]!) + run.from;
      frames.push({
        chapter: 'answer',
        narration: `Adding ${quote(s[next]!)} at ${next} would repeat the ${quote(s[copy]!)} at ${copy}, so it can't grow.`,
        panels: panel((k) => (k === next || k === copy ? 'rejected' : inRun(k) ? 'found' : 'default'), {
          ranges: runBand,
        }),
        goal: '',
      });
    }
  }

  frames.push({
    chapter: 'answer',
    narration:
      scenario?.narration.answer ??
      (run
        ? `The longest run has ${plural(len, 'character', 'characters')}: return ${len}.`
        : 'No characters means no run: return 0.'),
    panels: panel((k) => (inRun(k) ? 'found' : 'default'), { ranges: runBand }),
    output: len,
    goal: '',
  });

  // Without a watchOut the empty string would end at 5 frames (FR-14 needs 6): the Answer chapter then opens with
  // the goal line still showing over the empty string (§9 P04).
  if (!watchOut && frames.length < 6) {
    frames.splice(3, 0, {
      chapter: 'answer',
      narration: 's has length 0, so there is nothing to choose from.',
      panels: panel(() => 'default'),
      goal: GOAL,
    });
  }

  if (watchOut) {
    const pick = skippingPick(s);
    const chosen = new Set(pick.picked);
    const gap = pick.picked.findIndex((k, i) => i > 0 && k !== pick.picked[i - 1]! + 1);
    const arcs: StringArc[] = [
      { from: pick.picked[gap - 1]!, to: pick.picked[gap]!, label: 'must be consecutive', state: 'rejected' },
    ];
    const letters = pick.picked.map((k) => pick.text[k]!).join(', ');
    frames.push({
      chapter: 'watch-out',
      narration:
        scenario?.narration.watchOut ??
        `Picking ${letters} gives different letters, but it skips some in between: a substring can't skip.`,
      panels: {
        s: pick.own
          ? textPanel(s, names, (k) => (chosen.has(k) ? 'rejected' : 'default'), { arcs })
          : textPanel(pick.text, [], (k) => (chosen.has(k) ? 'rejected' : 'default'), { arcs }, 'w'),
      },
      enter: !pick.own,
      goal: '',
    });
  }
  return frames;
};
