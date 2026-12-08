/**
 * Valid Parentheses explainer (FR-14, FR-15, §9 P02): what, never how. Input: the characters enter, then the openers
 * are marked. Goal: every character `compare`, "every opener closed by its own kind, innermost first". Answer: one
 * arc per matching pair, nested arcs drawn higher; a valid string ends with every arc `found` and output true,
 * otherwise the first broken pair is `rejected` and the output is false. Watch out: [{]} with crossing arcs `rejected`.
 */
import type { StringArc } from '../../engine/schemas/string';
import type { VisualState } from '../../engine/types';
import type { ProblemExplainer, ProblemExplainerFrame } from '../types';
import { analyze, asParens, charsOf, isOpener, listAt, plural, stringPanel } from './model';

/** The crossing example of the watch-out (§9 P02). */
export const CROSSING = '[{]}';
const GOAL = 'each opener closed by its own kind, innermost first';

export const explainValidParentheses: ProblemExplainer = ({ input, scenario, watchOut }) => {
  const s = asParens(input);
  const chars = charsOf(s);
  const n = chars.length;
  const meaning = scenario?.mapping.find(([from]) => from === 's')?.[1];
  const { pairs, broken } = analyze(s);
  const valid = broken === null;
  const frames: ProblemExplainerFrame[] = [];
  const panel = (state: (k: number) => VisualState, arcs: StringArc[] = []) => ({
    s: stringPanel(chars, state, { arcs }),
  });

  frames.push({
    chapter: 'input',
    narration:
      n === 0
        ? 's is empty: there are no brackets at all.'
        : meaning
          ? `s holds ${meaning}: ${plural(n, 'character', 'characters')}.`
          : `s is a string of ${plural(n, 'bracket', 'brackets')}, each at a position starting at 0.`,
    panels: panel(() => 'default'),
    enter: true,
    goal: '',
  });
  frames.push({
    chapter: 'input',
    narration: 'Openers ( [ { start a group; closers ) ] } end the most recent open group.',
    panels: panel((k) => (isOpener(chars[k]!.value) ? 'range' : 'default')),
    goal: '',
  });
  frames.push({
    chapter: 'goal',
    narration:
      scenario?.narration.goal ?? 'Every opener must be closed by the same kind, in the reverse order it was opened.',
    panels: panel(() => 'compare'),
    goal: GOAL,
  });

  // Answer: one arc per matched pair, in the order the closers appear.
  const arcs: StringArc[] = [];
  const matched = new Set<number>();
  for (const [k, j] of pairs) {
    arcs.push({ from: k, to: j, label: '', state: 'found' });
    matched.add(k).add(j);
    frames.push({
      chapter: 'answer',
      narration: `${s[k]} at ${k} is closed by ${s[j]} at ${j}.`,
      panels: panel((x) => (matched.has(x) ? 'found' : 'default'), [...arcs]),
      goal: '',
    });
  }

  const bad = new Set<number>();
  if (broken?.kind === 'mismatch') {
    arcs.push({ from: broken.open, to: broken.close, label: 'wrong kind', state: 'rejected' });
    bad.add(broken.open).add(broken.close);
    frames.push({
      chapter: 'answer',
      narration: `${s[broken.close]} at ${broken.close} comes while ${s[broken.open]} at ${broken.open} is still open: wrong kind.`,
      panels: panel((x) => (bad.has(x) ? 'rejected' : matched.has(x) ? 'found' : 'default'), [...arcs]),
      goal: '',
    });
  } else if (broken?.kind === 'stray') {
    arcs.push({ from: broken.close, to: broken.close, label: 'no opener', state: 'rejected' });
    bad.add(broken.close);
    frames.push({
      chapter: 'answer',
      narration: `${s[broken.close]} at ${broken.close} has no open group to close.`,
      panels: panel((x) => (bad.has(x) ? 'rejected' : matched.has(x) ? 'found' : 'default'), [...arcs]),
      goal: '',
    });
  } else if (broken?.kind === 'unclosed') {
    for (const k of broken.opens) bad.add(k);
    frames.push({
      chapter: 'answer',
      narration: `${listAt(s, broken.opens)} ${broken.opens.length === 1 ? 'is' : 'are'} never closed.`,
      panels: panel((x) => (bad.has(x) ? 'rejected' : matched.has(x) ? 'found' : 'default'), [...arcs]),
      goal: '',
    });
  } else if (n === 0) {
    frames.push({
      chapter: 'answer',
      narration: 'Nothing is opened, so nothing is left open or closed wrongly.',
      panels: panel(() => 'default'),
      goal: '',
    });
  }

  const finalState = (x: number): VisualState => (bad.has(x) ? 'rejected' : matched.has(x) ? 'found' : 'default');
  frames.push({
    chapter: 'answer',
    narration:
      scenario?.narration.answer ??
      (valid
        ? 'Every bracket is closed by its own kind, in order: return true.'
        : 'So the brackets are not balanced: return false.'),
    panels: panel(finalState, [...arcs]),
    output: valid,
    goal: '',
  });

  // Without a watchOut a short string would end at 5 frames (FR-14 needs 6): the Answer chapter then opens with the
  // brackets back in their plain state under the goal line, before the pairs are drawn (§9 P02).
  if (!watchOut && frames.length < 6) {
    frames.splice(3, 0, {
      chapter: 'answer',
      narration:
        n === 0 ? 'With no brackets, there is nothing to pair up.' : 'Pair each closer with the opener it closes.',
      panels: panel(() => 'default'),
      goal: GOAL,
    });
  }

  if (watchOut) {
    const same = s === CROSSING;
    const cross = same ? chars : charsOf(CROSSING).map((c) => ({ ...c, id: `w${c.id}` }));
    frames.push({
      chapter: 'watch-out',
      narration:
        scenario?.narration.watchOut ??
        'In [{]} each bracket has a partner of its kind, but the pairs cross, so it is invalid.',
      panels: {
        s: stringPanel(cross, () => 'rejected', {
          arcs: [
            { from: 0, to: 2, label: 'pairs cross', state: 'rejected' },
            { from: 1, to: 3, label: '', state: 'rejected' },
          ],
        }),
      },
      enter: !same,
      goal: '',
    });
  }
  return frames;
};
