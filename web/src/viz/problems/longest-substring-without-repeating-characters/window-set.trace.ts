/**
 * Longest Substring · window with a set. Signature "shrink one step at a time" (§9 P04): panels `s` (StringView with
 * the window band, pointers `left` and `right`) and `window` (HashMapView used as a set). On a repeat, `left` moves
 * one cell per frame and each removed character leaves the set (struck through, then gone) until the repeat is gone.
 * The best window stays as a `ghost` band. Counter: pointer moves, so every single step of `left` shows as cost.
 * Ends on "Same answer, more work" with the comparison bars (FR-23, §9 text over D-025's memory rule, as P10).
 */
import type { HashMapRow } from '../../engine/schemas/hashmap';
import type { StringRange, StringViewState } from '../../engine/schemas/string';
import type { Frame, Tracer, VisualState } from '../../engine/types';
import { POINTER_MOVES, asText, charLabel, mapPanel, plural, quote, setText, textNames, textPanel } from './model';
import { traceWindowJump } from './window-jump.trace';

export const traceWindowSet: Tracer = (input, options = {}) => {
  const s = asText(input);
  const n = s.length;
  const names = textNames(options.names, s);
  const frames: Frame[] = [];
  const window: string[] = []; // insertion order, as the set panel lists it
  let left = 0;
  let best = 0;
  let bestSpan: { from: number; to: number } | null = null;
  let moves = 0;

  const vars = (right?: number): Frame['vars'] => [
    ['s', quote(s)],
    ['left', left],
    ['right', right ?? '—'],
    ['best', best],
    ['window', setText(window)],
  ];
  const push = (f: Omit<Frame, 'counter'>) => frames.push({ ...f, counter: { label: POINTER_MOVES, value: moves } });
  /** Window band from `left` to `to` (none when empty) and the ghost "best" band when it differs. */
  const bands = (to: number): StringRange[] => {
    const out: StringRange[] = [];
    if (bestSpan && !(bestSpan.from === left && bestSpan.to === to))
      out.push({ from: bestSpan.from, to: bestSpan.to, state: 'ghost' });
    if (to >= left) out.push({ from: left, to, state: 'range' });
    return out;
  };
  const sPanel = (
    right: number,
    windowTo: number,
    over: Record<number, VisualState> = {},
    primary: 'left' | 'right' = 'right',
  ): StringViewState =>
    textPanel(s, names, (k) => over[k] ?? (k < left ? 'done' : k === right ? 'active' : 'default'), {
      pointers: [
        { name: 'left', index: left, ...(primary === 'left' ? { primary: true } : {}) },
        { name: 'right', index: right, ...(primary === 'right' ? { primary: true } : {}) },
      ],
      ranges: bands(windowTo),
    });
  const setPanel = (mark: Record<string, VisualState> = {}) =>
    mapPanel(window.map((c): HashMapRow => ({ key: c, state: mark[c] ?? 'default' })));

  push({
    step: 'init',
    narration:
      n === 0
        ? 'Start with an empty window. s is empty, so there is nothing to read.'
        : 'Start with an empty window: left = 0, best = 0. right will read s one character at a time.',
    panels: {
      s: textPanel(s, names, () => 'default', { pointers: n === 0 ? [] : [{ name: 'left', index: 0 }] }),
      window: setPanel(),
    },
    vars: vars(),
  });

  for (let right = 0; right < n; right++) {
    const ch = s[right]!;
    moves++;
    push({
      step: 'extend',
      narration: `Move right to ${right}: s[${right}] = ${charLabel(s, right, names)}.`,
      panels: { s: sPanel(right, right - 1), window: setPanel() },
      vars: vars(right),
    });

    if (window.includes(ch)) {
      const copy = s.lastIndexOf(ch, right - 1);
      push({
        step: 'shrink',
        narration: `${quote(ch)} is already in the window (at ${copy}). Shrink from the left until it is gone.`,
        panels: {
          s: sPanel(right, right - 1, { [copy]: 'rejected', [right]: 'compare' }),
          window: setPanel({ [ch]: 'rejected' }),
        },
        vars: vars(right),
        keyMoment: { label: 'Repeat found' },
      });
      while (window.includes(ch)) {
        const gone = s[left]!;
        window.splice(window.indexOf(gone), 1);
        left++;
        moves++;
        const leaving = mapPanel([
          ...window.map((c): HashMapRow => ({ key: c, state: 'default' })),
          { key: gone, state: 'rejected' },
        ]);
        push({
          step: 'shrink',
          narration: window.includes(ch)
            ? `Remove ${quote(gone)} and step left to ${left}. ${quote(ch)} is still inside.`
            : `Remove ${quote(gone)} and step left to ${left}. The repeat is gone.`,
          panels: { s: sPanel(right, right - 1, { [right]: 'compare' }, 'left'), window: leaving },
          vars: vars(right),
        });
      }
    }

    window.push(ch);
    push({
      step: 'add',
      narration: `Add ${quote(ch)} to the set: the window is now ${left} to ${right}.`,
      panels: { s: sPanel(right, right), window: setPanel({ [ch]: 'new' }) },
      vars: vars(right),
    });

    const size = right - left + 1;
    if (size > best) {
      best = size;
      bestSpan = { from: left, to: right };
      push({
        step: 'update-best',
        narration: `The window holds ${plural(size, 'character', 'characters')}, more than before: best = ${best}.`,
        panels: { s: sPanel(right, right), window: setPanel() },
        vars: vars(right),
        keyMoment: { label: 'New longest' },
      });
    } else {
      push({
        step: 'update-best',
        narration: `The window holds ${plural(size, 'character', 'characters')}; best stays ${best}.`,
        panels: { s: sPanel(right, right), window: setPanel() },
        vars: vars(right),
      });
    }
  }

  const jump = traceWindowJump(input).at(-1)?.counter.value ?? 0;
  const span = bestSpan;
  push({
    step: 'return',
    narration:
      n === 0
        ? `Return 0. Nothing was read, so neither way moved a pointer.`
        : moves === jump
          ? `Return ${best}. That took ${plural(moves, 'pointer move', 'pointer moves')}; jumping saves nothing on this input.`
          : `Return ${best}. That took ${plural(moves, 'pointer move', 'pointer moves')}; jumping takes ${jump}.`,
    panels: {
      s: textPanel(s, names, (k) => (span && k >= span.from && k <= span.to ? 'found' : 'done'), {
        ranges: span ? [{ from: span.from, to: span.to, state: 'found' }] : [],
      }),
      window: setPanel(),
    },
    vars: vars(),
    keyMoment: { label: 'Same answer, more work' },
    compare: {
      mine: moves,
      optimal: jump,
      mineLabel: `Window with a set · ${plural(moves, 'move', 'moves')}`,
      optimalLabel: `Window with jumps · ${plural(jump, 'move', 'moves')}`,
    },
    result: best,
  });
  return frames;
};
