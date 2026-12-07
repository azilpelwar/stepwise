/**
 * Valid Parentheses · stack (default). Signature "drop in, match the top" (§9 P02): panels `s` (StringView with
 * cursor `i`) and `stack` (StackView). An opener `fly`s from the string onto the stack; a closer `fly`s up to the
 * stack top: a match turns both `found` and the opener pops (`exit`); a mismatch or an empty stack turns them
 * `rejected`. At the end, leftover openers are `rejected`. Counter: characters read.
 */
import { STACK_TOP_ID, type StackItem } from '../../engine/schemas/stack';
import type { Effect, Frame, Tracer, VisualState } from '../../engine/types';
import { PAIRS, asParens, charsOf, isOpener, listAt, listText, plural, quote, stackPanel, stringPanel } from './model';

export const STACK_COUNTER = 'characters read';

export const traceStack: Tracer = (input) => {
  const s = asParens(input);
  const chars = charsOf(s);
  const n = chars.length;
  const frames: Frame[] = [];
  const stack: StackItem[] = [];
  let reads = 0;

  const vars = (i?: number, ch?: string): Frame['vars'] => [
    ['s', quote(s)],
    ['i', i ?? '—'],
    ['ch', ch ?? '—'],
    ['stack', listText(stack.map((item) => item.value as string))],
  ];
  const push = (f: Omit<Frame, 'counter'>) => frames.push({ ...f, counter: { label: STACK_COUNTER, value: reads } });
  const items = (mark: Record<string, VisualState> = {}, exit?: string) =>
    stackPanel(
      stack.map((item) => ({
        ...item,
        state: mark[item.id] ?? 'default',
        ...(item.id === exit ? { exit: true } : {}),
      })),
    );

  push({
    step: 'init',
    narration:
      n === 0
        ? 'Start with an empty stack. s is empty, so there is nothing to read.'
        : 'Start with an empty stack, then read s one character at a time.',
    panels: { s: stringPanel(chars, () => 'default'), stack: items() },
    vars: vars(),
  });

  for (let i = 0; i < n; i++) {
    const ch = chars[i]!.value;
    reads++;
    const pointers = [{ name: 'i', index: i, primary: true }];
    const st =
      (over: Record<number, VisualState> = {}) =>
      (k: number): VisualState =>
        over[k] ?? (k < i ? 'done' : k === i ? 'active' : 'default');
    const sAt = (over: Record<number, VisualState> = {}) => stringPanel(chars, st(over), { pointers });

    push({ step: 'loop', narration: `Read s[${i}] = ${ch}.`, panels: { s: sAt(), stack: items() }, vars: vars(i, ch) });

    if (isOpener(ch)) {
      stack.push({ id: String(i), value: ch, state: 'default' });
      push({
        step: 'push',
        narration: `${ch} opens a group: push it onto the stack.`,
        panels: { s: sAt(), stack: items({ [String(i)]: 'new' }) },
        vars: vars(i, ch),
        effects: [
          { kind: 'fly', from: { panel: 's', id: String(i) }, to: { panel: 'stack', id: String(i) }, label: ch },
        ],
      });
      continue;
    }

    const top = stack.at(-1);
    const fly: Effect = {
      kind: 'fly',
      from: { panel: 's', id: String(i) },
      to: { panel: 'stack', id: top ? top.id : STACK_TOP_ID },
      label: ch,
    };
    if (top && top.value === PAIRS[ch]) {
      const k = Number(top.id);
      push({
        step: 'check-top',
        narration: `${ch} matches the ${top.value} on top of the stack.`,
        panels: { s: sAt({ [i]: 'found', [k]: 'found' }), stack: items({ [top.id]: 'found' }) },
        vars: vars(i, ch),
        effects: [fly],
      });
      push({
        step: 'pop',
        narration: `Pop ${top.value}: the pair ${top.value}${ch} at ${k} and ${i} is closed.`,
        panels: { s: sAt({ [i]: 'found', [k]: 'found' }), stack: items({ [top.id]: 'found' }, top.id) },
        vars: vars(i, ch),
      });
      stack.pop();
      continue;
    }

    // Mismatch, or nothing open to close.
    const over: Record<number, VisualState> = { [i]: 'rejected' };
    if (top) over[Number(top.id)] = 'rejected';
    const panels = { s: sAt(over), stack: items(top ? { [top.id]: 'rejected' } : {}) };
    push({
      step: 'check-top',
      narration: top
        ? `${ch} can't close the ${top.value} on top: wrong kind.`
        : `${ch} has nothing to close: the stack is empty.`,
      panels,
      vars: vars(i, ch),
      effects: [fly],
      keyMoment: { label: 'Mismatch' },
    });
    push({
      step: 'fail',
      narration: `A bad closer means s can't be balanced, so stop here.`,
      panels,
      vars: vars(i, ch),
    });
    push({
      step: 'return',
      narration: `Return false after reading ${plural(reads, 'character', 'characters')} of ${n}.`,
      panels,
      vars: vars(i, ch),
      result: false,
    });
    return frames;
  }

  if (stack.length > 0) {
    const left = stack.map((item) => Number(item.id));
    const mark = Object.fromEntries(stack.map((item) => [item.id, 'rejected' as VisualState]));
    push({
      step: 'return',
      narration: `${listAt(s, left)} ${left.length === 1 ? 'is' : 'are'} never closed: return false.`,
      panels: { s: stringPanel(chars, (k) => (left.includes(k) ? 'rejected' : 'done')), stack: items(mark) },
      vars: vars(),
      keyMoment: { label: 'Unclosed opener' },
      result: false,
    });
    return frames;
  }

  push({
    step: 'return',
    narration:
      n === 0
        ? 'Nothing was opened, so nothing is left open: return true.'
        : 'Every closer matched and the stack is empty: return true.',
    panels: { s: stringPanel(chars, () => 'found'), stack: items() },
    vars: vars(),
    keyMoment: { label: 'All matched' },
    result: true,
  });
  return frames;
};
