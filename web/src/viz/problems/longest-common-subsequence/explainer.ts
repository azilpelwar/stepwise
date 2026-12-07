/**
 * Longest Common Subsequence explainer (FR-14, FR-15, §9 P11): what, never how. Input: the two strings as two rows of
 * cells, labelled with their scenario meaning → Goal: every character `compare`, "longest shared sequence = ?" →
 * Answer: the matched characters `found` in both rows, joined by lines that never cross; then the output card →
 * Watch out: two crossing lines, `rejected`, "order must be kept".
 */
import type { VisualState } from '../../engine/types';
import type { ProblemExplainer, ProblemExplainerFrame } from '../types';
import { asLcs, ch, crossingPairs, matchedPairs, plural, stringsPanel, type StringsOptions } from './model';
import type { LcsLink } from './schemas';

const GOAL = 'Find the longest sequence of characters that appears in both, in order, not necessarily together.';

const quoted = (s: string): string => `"${s}"`;

export const explainLcs: ProblemExplainer = ({ input, scenario, watchOut }) => {
  const { text1, text2 } = asLcs(input);
  const meaning = (field: string) => scenario?.mapping.find(([from]) => from === field)?.[1];
  const m1 = meaning('text1');
  const m2 = meaning('text2');
  const labels = { topLabel: m1 ? `text1 · ${m1}` : 'text1', bottomLabel: m2 ? `text2 · ${m2}` : 'text2' };
  const panel = (o: StringsOptions = {}) => ({ strings: stringsPanel(text1, text2, { ...labels, ...o }) });
  const pairs = matchedPairs(text1, text2);
  const answer = pairs.length;
  const inTop = (k: number) => pairs.some(([a]) => a === k);
  const inBottom = (k: number) => pairs.some(([, b]) => b === k);
  const foundLinks: LcsLink[] = pairs.map(([a, b]) => ({ from: a, to: b, state: 'found' }));
  const answerView: StringsOptions = {
    top: (k): VisualState => (inTop(k) ? 'found' : 'done'),
    bottom: (k): VisualState => (inBottom(k) ? 'found' : 'done'),
    links: foundLinks,
  };
  const describe = (name: string, s: string, what: string | undefined) => {
    if (s.length === 0) return `${name} is empty: no characters at all.`;
    return what
      ? `${name} is ${what}: ${quoted(s)}, ${plural(s.length, 'character', 'characters')}.`
      : `${name} = ${quoted(s)}, ${plural(s.length, 'character', 'characters')}.`;
  };

  const frames: ProblemExplainerFrame[] = [
    { chapter: 'input', narration: describe('text1', text1, m1), panels: panel(), enter: true, goal: '' },
    { chapter: 'input', narration: describe('text2', text2, m2), panels: panel(), goal: '' },
    {
      chapter: 'goal',
      narration: scenario?.narration.goal ?? GOAL,
      panels: panel({ top: () => 'compare', bottom: () => 'compare' }),
      goal: 'longest shared sequence = ?',
    },
    {
      chapter: 'answer',
      narration:
        answer > 0
          ? `${pairs.map(([a]) => text1[a]).join(', ')} appear in both, in the same order, and no two lines cross.`
          : 'No character of text1 appears in text2, so not a single line can be drawn.',
      panels: panel(answerView),
      goal: '',
    },
    {
      chapter: 'answer',
      narration:
        scenario?.narration.answer ??
        `The longest common subsequence has ${plural(answer, 'character', 'characters')}: return ${answer}.`,
      panels: panel(answerView),
      output: answer,
      goal: '',
    },
  ];

  // Without a watchOut the Answer chapter gets one more beat (FR-14's 6-frame minimum): the matched characters turn
  // `found` in both rows first, then the lines join them, then the output card (§9 P11).
  if (!watchOut) {
    const empty = text1.length === 0 ? 'text1' : text2.length === 0 ? 'text2' : null;
    frames.splice(3, 0, {
      chapter: 'answer',
      narration:
        answer > 0
          ? `These characters are in both strings: ${pairs.map(([a]) => text1[a]).join(', ')}.`
          : empty
            ? `${empty} is empty, so the two strings share nothing.`
            : `${quoted(text1)} and ${quoted(text2)} have no character in common.`,
      panels: panel(answer > 0 ? { top: answerView.top, bottom: answerView.bottom } : {}),
      goal: '',
    });
  }

  if (watchOut) {
    const cross = crossingPairs(text1, text2, pairs);
    let o: StringsOptions;
    let narration: string;
    if (cross) {
      const [[a, b], [c, d]] = cross;
      o = {
        top: (k) => (k === a || k === c ? 'rejected' : 'default'),
        bottom: (k) => (k === b || k === d ? 'rejected' : 'default'),
        links: [
          { from: a, to: b, state: 'rejected', label: 'order must be kept' },
          { from: c, to: d, state: 'rejected' },
        ],
      };
      narration = `${ch(text1[a])} then ${ch(text1[c])} in text1, but the other way round in text2: those lines cross, so only one counts.`;
    } else if (answer > 0) {
      o = answerView;
      narration = 'The shared characters may have gaps between them, but every line starts right of the one before it.';
    } else {
      o = { top: () => 'rejected', bottom: () => 'rejected' };
      narration = 'Nothing is shared, so there is no order to keep: an empty sequence has length 0.';
    }
    frames.push({
      chapter: 'watch-out',
      narration: scenario?.narration.watchOut ?? narration,
      panels: panel(o),
      output: answer,
      goal: '',
    });
  }
  return frames;
};
