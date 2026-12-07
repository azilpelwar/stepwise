/**
 * Longest Substring · window with jumps (default). Signature "jump past the last copy" (§9 P04): panels `s`,
 * `jump` (the row "left = lastSeen[ch] + 1" with the new start in its chip) and `lastSeen` (HashMapView char →
 * index). Each `lookup` `fly`s from s[right] to its row (or a dashed "not found" row); on a repeat inside the window,
 * `left` jumps in one `move` to lastSeen[ch] + 1, with an arc over the skipped stretch. Counter: pointer moves.
 */
import { MISS_ID, type HashMapRow } from '../../engine/schemas/hashmap';
import type { NeedState } from '../../engine/schemas/need';
import type { StringArc, StringRange, StringViewState } from '../../engine/schemas/string';
import type { Effect, Frame, Tracer, VisualState } from '../../engine/types';
import { POINTER_MOVES, asText, charLabel, mapPanel, mapText, plural, quote, textNames, textPanel } from './model';

const LAST_SEEN_COLUMNS: [string, string] = ['char', 'last index'];

export const traceWindowJump: Tracer = (input, options = {}) => {
  const s = asText(input);
  const n = s.length;
  const names = textNames(options.names, s);
  const frames: Frame[] = [];
  const lastSeen = new Map<string, number>();
  let left = 0;
  let best = 0;
  let bestSpan: { from: number; to: number } | null = null;
  let moves = 0;

  const vars = (right?: number): Frame['vars'] => [
    ['s', quote(s)],
    ['left', left],
    ['right', right ?? '—'],
    ['ch', right === undefined ? '—' : quote(s[right]!)],
    ['best', best],
    ['lastSeen', mapText(lastSeen)],
  ];
  const push = (f: Omit<Frame, 'counter'>) => frames.push({ ...f, counter: { label: POINTER_MOVES, value: moves } });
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
    extra: { primary?: 'left' | 'right'; arcs?: StringArc[] } = {},
  ): StringViewState => {
    const primary = extra.primary ?? 'right';
    return textPanel(s, names, (k) => over[k] ?? (k < left ? 'done' : k === right ? 'active' : 'default'), {
      pointers: [
        { name: 'left', index: left, ...(primary === 'left' ? { primary: true } : {}) },
        { name: 'right', index: right, ...(primary === 'right' ? { primary: true } : {}) },
      ],
      ranges: bands(windowTo),
      arcs: extra.arcs ?? [],
    });
  };
  const seenPanel = (mark: Record<string, VisualState> = {}, miss?: string) =>
    mapPanel(
      [...lastSeen].map(([c, at]): HashMapRow => {
        const row: HashMapRow = { key: c, value: at, state: mark[c] ?? 'default' };
        const name = names[at];
        if (name) row.name = name;
        return row;
      }),
      { columns: LAST_SEEN_COLUMNS, ...(miss !== undefined ? { miss } : {}) },
    );
  const jumpRow = (last?: number): NeedState =>
    last === undefined
      ? { kind: 'need', label: 'jump', equation: 'left = lastSeen[ch] + 1', chip: null }
      : { kind: 'need', label: 'jump', equation: `left = ${last} + 1 =`, chip: last + 1 };

  push({
    step: 'init',
    narration:
      n === 0
        ? 'Start with an empty lastSeen. s is empty, so there is nothing to read.'
        : 'lastSeen will hold where each character was last seen. left = 0, best = 0; right reads s.',
    panels: {
      s: textPanel(s, names, () => 'default', { pointers: n === 0 ? [] : [{ name: 'left', index: 0 }] }),
      jump: jumpRow(),
      lastSeen: seenPanel(),
    },
    vars: vars(),
  });

  for (let right = 0; right < n; right++) {
    const ch = s[right]!;
    moves++;
    push({
      step: 'extend',
      narration: `Move right to ${right}: ch = ${charLabel(s, right, names)}.`,
      panels: { s: sPanel(right, right - 1), jump: jumpRow(), lastSeen: seenPanel() },
      vars: vars(right),
    });

    const last = lastSeen.get(ch);
    const from = { panel: 's', id: String(right) };
    if (last === undefined) {
      push({
        step: 'lookup',
        narration: `${quote(ch)} isn't in lastSeen: no repeat, so left stays at ${left}.`,
        panels: { s: sPanel(right, right - 1, { [right]: 'compare' }), jump: jumpRow(), lastSeen: seenPanel({}, ch) },
        vars: vars(right),
        effects: [{ kind: 'fly', from, to: { panel: 'lastSeen', id: MISS_ID }, label: ch }],
      });
    } else if (last < left) {
      push({
        step: 'lookup',
        narration: `${quote(ch)} was last at ${last}, before left = ${left}: already outside the window, so left stays.`,
        panels: {
          s: sPanel(right, right - 1, { [right]: 'compare' }),
          jump: jumpRow(),
          lastSeen: seenPanel({ [ch]: 'done' }),
        },
        vars: vars(right),
        effects: [{ kind: 'fly', from, to: { panel: 'lastSeen', id: ch }, label: ch }],
      });
    } else {
      const fly: Effect = { kind: 'fly', from, to: { panel: 'lastSeen', id: ch }, label: ch };
      push({
        step: 'lookup',
        narration: `${quote(ch)} was last seen at ${last}, inside the window: a repeat.`,
        panels: {
          s: sPanel(right, right - 1, { [last]: 'rejected', [right]: 'compare' }),
          jump: jumpRow(),
          lastSeen: seenPanel({ [ch]: 'rejected' }),
        },
        vars: vars(right),
        effects: [fly],
      });
      const old = left;
      left = last + 1;
      moves++;
      push({
        step: 'jump',
        narration: `Jump left from ${old} straight to ${last} + 1 = ${left}, past the old ${quote(ch)}, in one move.`,
        panels: {
          s: sPanel(
            right,
            right - 1,
            { [right]: 'compare' },
            { primary: 'left', arcs: [{ from: old, to: left, label: `jump to ${left}`, state: 'compare' }] },
          ),
          jump: jumpRow(last),
          lastSeen: seenPanel({ [ch]: 'compare' }),
        },
        vars: vars(right),
        keyMoment: { label: 'Jump' },
      });
    }

    const prev = lastSeen.get(ch);
    lastSeen.set(ch, right);
    push({
      step: 'record',
      narration:
        prev === undefined
          ? `Record lastSeen[${quote(ch)}] = ${right}.`
          : `Update lastSeen[${quote(ch)}] from ${prev} to ${right}.`,
      panels: {
        s: sPanel(right, right),
        jump: jumpRow(),
        lastSeen: seenPanel({ [ch]: prev === undefined ? 'new' : 'active' }),
      },
      vars: vars(right),
    });

    const size = right - left + 1;
    const grew = size > best;
    if (grew) {
      best = size;
      bestSpan = { from: left, to: right };
    }
    push({
      step: 'update-best',
      narration: grew
        ? `The window holds ${plural(size, 'character', 'characters')}, more than before: best = ${best}.`
        : `The window holds ${plural(size, 'character', 'characters')}; best stays ${best}.`,
      panels: { s: sPanel(right, right), jump: jumpRow(), lastSeen: seenPanel() },
      vars: vars(right),
      ...(grew ? { keyMoment: { label: 'New longest' } } : {}),
    });
  }

  const span = bestSpan;
  push({
    step: 'return',
    narration:
      n === 0
        ? 'Nothing was read, so the longest run is empty: return 0.'
        : `Return ${best}, after ${plural(moves, 'pointer move', 'pointer moves')}: each character read once, each repeat one jump.`,
    panels: {
      s: textPanel(s, names, (k) => (span && k >= span.from && k <= span.to ? 'found' : 'done'), {
        ranges: span ? [{ from: span.from, to: span.to, state: 'found' }] : [],
      }),
      jump: jumpRow(),
      lastSeen: seenPanel(),
    },
    vars: vars(),
    ...(n === 0 ? { keyMoment: { label: 'Empty string: 0' } } : {}),
    result: best,
  });
  return frames;
};
