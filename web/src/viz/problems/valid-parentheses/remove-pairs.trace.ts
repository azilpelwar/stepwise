/**
 * Valid Parentheses · remove pairs. Signature "collapse until stuck" (§9 P02): one panel `s` (StringView). Each pass
 * scans for a side-by-side pair (), [] or {}; a pair is emphasized (`found`), then collapses out (`exit`) while the
 * string closes the gap (`move`). The counter, characters scanned, counts each character as it enters the window
 * (two on a fresh window, at the start of a pass or after a removal; one as the window slides), so a pass reads about
 * len(s) and the count climbs with every pass: the repeated work. Ends
 * on "Same answer, more work" with the comparison bars (FR-23, D-025).
 */
import type { Frame, Tracer, VisualState } from '../../engine/types';
import { asParens, charsOf, plural, quote, stringPanel, type Char } from './model';
import { traceStack } from './stack.trace';

export const REMOVE_PAIRS_COUNTER = 'characters scanned';
const PAIR_TEXT = new Set(['()', '[]', '{}']);

export const traceRemovePairs: Tracer = (input) => {
  const original = asParens(input);
  let chars: Char[] = charsOf(original);
  const frames: Frame[] = [];
  let scanned = 0;
  let removed = true;

  const text = () => chars.map((c) => c.value).join('');
  const vars = (i?: number): Frame['vars'] => [
    ['s', quote(text())],
    ['removed', removed],
    ['i', i ?? '—'],
  ];
  const push = (f: Omit<Frame, 'counter'>) =>
    frames.push({ ...f, counter: { label: REMOVE_PAIRS_COUNTER, value: scanned } });

  push({
    step: 'init',
    narration: 'Delete side-by-side pairs like () again and again. If everything disappears, s was balanced.',
    panels: { s: stringPanel(chars, () => 'default') },
    vars: vars(),
  });

  for (let pass = 1; removed; pass++) {
    removed = false;
    let count = 0;
    let i = 0;
    let fresh = true; // both window characters are unread: start of a pass, or a pair just collapsed out
    while (i + 1 < chars.length) {
      scanned += fresh ? 2 : 1;
      fresh = false;
      const a = chars[i]!.value;
      const b = chars[i + 1]!.value;
      const pair = PAIR_TEXT.has(a + b);
      const lead = i === 0 && pass > 1 ? `Pass ${pass}: ` : '';
      const at = i;
      push({
        step: 'scan',
        narration: pair
          ? `${lead}${a}${b} at ${i}: a matching pair, side by side.`
          : `${lead}${a}${b} at ${i} is not a pair. Move on.`,
        panels: {
          s: stringPanel(
            chars,
            (k): VisualState => (k === at || k === at + 1 ? (pair ? 'found' : 'compare') : 'default'),
            {
              pointers: [{ name: 'i', index: i, primary: true }],
              ranges: [{ from: i, to: i + 1, state: 'range' }],
            },
          ),
        },
        vars: vars(i),
      });
      if (!pair) {
        i += 1;
        continue;
      }
      removed = true;
      fresh = true;
      count++;
      push({
        step: 'remove',
        narration: `Remove ${a}${b}; the rest of the string closes the gap.`,
        panels: {
          // The pair collapses out; `i` now points at the character that slid into place (array index i + 2).
          s: stringPanel(
            chars,
            (k): VisualState => (k === at || k === at + 1 ? 'found' : 'default'),
            { pointers: [{ name: 'i', index: i + 2, primary: true }] },
            (k) => k === at || k === at + 1,
          ),
        },
        vars: [
          ['s', quote(text().slice(0, i) + text().slice(i + 2))],
          ['removed', true],
          ['i', i],
        ],
      });
      chars = [...chars.slice(0, i), ...chars.slice(i + 2)];
    }

    const left = text();
    if (removed) {
      push({
        step: 'pass-done',
        narration: `Pass ${pass} removed ${plural(count, 'pair', 'pairs')}, so scan again${left ? ` ${quote(left)}` : ''}.`,
        panels: { s: stringPanel(chars, () => 'default') },
        vars: vars(),
      });
    } else if (left.length === 0) {
      push({
        step: 'pass-done',
        narration: `Pass ${pass} has nothing left to scan: the string is empty.`,
        panels: { s: stringPanel(chars, () => 'default') },
        vars: vars(),
        keyMoment: { label: 'Empty: everything matched' },
      });
    } else {
      push({
        step: 'pass-done',
        narration: `Pass ${pass} removed nothing: ${quote(left)} is stuck.`,
        panels: { s: stringPanel(chars, () => 'rejected') },
        vars: vars(),
        keyMoment: { label: 'Stuck: nothing left to remove' },
      });
    }
  }

  const result = chars.length === 0;
  const reads = traceStack({ s: original }).at(-1)?.counter.value ?? 0;
  push({
    step: 'return',
    narration: `Return ${result}. That took ${plural(scanned, 'character', 'characters')} scanned; the stack reads ${reads}.`,
    panels: { s: stringPanel(chars, () => (result ? 'found' : 'rejected')) },
    vars: vars(),
    keyMoment: { label: 'Same answer, more work' },
    compare: {
      mine: scanned,
      optimal: reads,
      mineLabel: `Remove pairs · ${plural(scanned, 'character', 'characters')}`,
      optimalLabel: `Stack · ${plural(reads, 'character', 'characters')}`,
    },
    result,
  });
  return frames;
};
