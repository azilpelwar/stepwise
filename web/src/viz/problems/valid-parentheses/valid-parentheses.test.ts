// @vitest-environment node
import { describe, expect, it } from 'vitest';
import '../../engine/schemas';
import '../../engine/schemas/stack';
import '../../engine/schemas/string';
import { checkSignatures, checkTrace } from '../../engine/checks';
import { assertProblemChecks } from '../../engine/testing';
import type { StackViewState } from '../../engine/schemas/stack';
import type { StringViewState } from '../../engine/schemas/string';
import type { Frame } from '../../engine/types';
import validParentheses, { validParenthesesDetails } from './index';
import { MESSAGES } from './inputs';
import { CROSSING } from './explainer';

const WATCH_OUT = 'Brackets must close in the reverse order they opened. Crossing pairs like [{]} are invalid.';
const approaches = Object.entries(validParentheses.approaches).map(([key, a]) => ({ key, ...a }));
const sOf = (f: { panels: Record<string, unknown> } | undefined) => f?.panels.s as StringViewState;
const stackOf = (f: Frame | undefined) => f?.panels.stack as StackViewState;
const text = (st: StringViewState) =>
  st.cells
    .filter((c) => !c.exit)
    .map((c) => c.value)
    .join('');
const stack = validParentheses.approaches.stack!.trace;
const removePairs = validParentheses.approaches['remove-pairs']!.trace;

describe('valid-parentheses problem checks (EN-8, EN-13–EN-15, EN-22, EN-24–EN-26)', () => {
  it('passes every engine check on the examples and 200 seeded random inputs', () => {
    const report = assertProblemChecks({
      slug: validParentheses.slug,
      approaches,
      explainer: validParentheses.explainer,
      reference: validParentheses.reference,
      inputs: validParentheses.inputs,
      orderInsensitive: validParentheses.orderInsensitive,
      leadPanel: validParentheses.leadPanel,
    });
    expect(report.stats.examples).toBe(3);
    expect(report.stats.randomInputs).toBe(200);
  });

  it('declares two different signatures (VS-41)', () => {
    expect(checkSignatures(approaches)).toEqual([]);
  });

  it('every trace of the largest inputs stays under 2,000 frames (EN-5)', () => {
    for (const s of [
      '(((((((())))))))',
      '((((((((((((((((',
      '{[({[({[]})]})]}',
      '()()()()()()()()',
      '[{]}[{]}[{]}[{]}',
    ]) {
      for (const a of approaches) {
        const frames = a.trace({ s });
        expect(frames.length).toBeLessThan(2000);
        expect(
          checkTrace(frames, {
            declaredPanels: a.panelKinds,
            expected: validParentheses.reference({ s }),
            counterLabel: a.counterLabel,
          }),
        ).toEqual([]);
      }
    }
  });
});

describe('valid-parentheses explainer', () => {
  const scenario = {
    icon: 'code',
    title: 'Check brackets after formatting',
    story: 'x',
    mapping: [
      ['s', 'the brackets the formatter kept'],
      ['answer', 'whether the code balances'],
    ] as Array<[string, string]>,
    narration: { goal: 'G', answer: 'A', watchOut: 'W' },
  };

  it('Example 1: characters enter, goal, nested found arcs, output true, then the crossing watch-out', () => {
    const frames = validParentheses.explainer({
      input: { s: '([]{})' },
      expected: true,
      scenario,
      watchOut: WATCH_OUT,
    });
    expect(frames.map((f) => f.chapter)).toEqual([
      'input',
      'input',
      'goal',
      'answer',
      'answer',
      'answer',
      'answer',
      'watch-out',
    ]);
    expect(frames[0]?.enter).toBe(true);
    expect(frames[0]?.narration).toBe('s holds the brackets the formatter kept: 6 characters.');
    expect(frames[2]?.goal).toBe('each opener closed by its own kind, innermost first');
    expect(sOf(frames[2]).cells.every((c) => c.state === 'compare')).toBe(true);
    expect(sOf(frames[5]).arcs.map((a) => [a.from, a.to, a.state])).toEqual([
      [1, 2, 'found'],
      [3, 4, 'found'],
      [0, 5, 'found'],
    ]);
    expect(frames[6]).toMatchObject({ output: true, narration: 'A' });
    const w = frames[7]!;
    expect(text(sOf(w))).toBe(CROSSING);
    expect(sOf(w).arcs.map((a) => [a.from, a.to, a.state])).toEqual([
      [0, 2, 'rejected'],
      [1, 3, 'rejected'],
    ]);
    expect(w.narration).toBe('W');
    expect(w.enter).toBe(true);
  });

  it('Example 2: the first broken pair is rejected and the output is false', () => {
    const frames = validParentheses.explainer({
      input: { s: '[{]}' },
      expected: false,
      scenario: null,
      watchOut: WATCH_OUT,
    });
    const broken = frames.find((f) => sOf(f).arcs.some((a) => a.state === 'rejected') && f.chapter === 'answer');
    expect(sOf(broken).arcs).toEqual([{ from: 1, to: 2, label: 'wrong kind', state: 'rejected' }]);
    expect(broken?.narration).toBe('] at 2 comes while { at 1 is still open: wrong kind.');
    expect(frames.filter((f) => f.chapter === 'answer').at(-1)?.output).toBe(false);
    expect(frames.at(-1)?.enter).toBe(false);
  });

  it('empty input (EC-7) still has 6 frames and outputs true', () => {
    const frames = validParentheses.explainer({
      input: { s: '' },
      expected: true,
      scenario: null,
      watchOut: WATCH_OUT,
    });
    expect(frames).toHaveLength(6);
    expect(frames[0]?.narration).toBe('s is empty: there are no brackets at all.');
    expect(frames.find((f) => f.output !== undefined)?.output).toBe(true);
  });

  it('custom inputs give 6–20 frames ending on Watch out (FR-14)', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const input = validParentheses.inputs.randomValid(seed);
      const frames = validParentheses.explainer({
        input,
        expected: validParentheses.reference(input),
        scenario: null,
        watchOut: WATCH_OUT,
      });
      expect(frames.length).toBeGreaterThanOrEqual(6);
      expect(frames.length).toBeLessThanOrEqual(20);
      expect(frames.at(-1)?.chapter).toBe('watch-out');
    }
  });
});

describe('valid-parentheses stack trace (signature: drop in, match the top)', () => {
  it('Example 1: pushes with a fly, matches the top, pops with exit, ends "All matched"', () => {
    const frames = stack({ s: '([]{})' });
    expect(frames.map((f) => f.step)).toEqual([
      'init',
      'loop',
      'push',
      'loop',
      'push',
      'loop',
      'check-top',
      'pop',
      'loop',
      'push',
      'loop',
      'check-top',
      'pop',
      'loop',
      'check-top',
      'pop',
      'return',
    ]);
    expect(frames[2]?.effects).toEqual([
      { kind: 'fly', from: { panel: 's', id: '0' }, to: { panel: 'stack', id: '0' }, label: '(' },
    ]);
    expect(stackOf(frames[2]).items).toEqual([{ id: '0', value: '(', state: 'new' }]);
    expect(frames[6]?.effects).toEqual([
      { kind: 'fly', from: { panel: 's', id: '2' }, to: { panel: 'stack', id: '1' }, label: ']' },
    ]);
    expect(stackOf(frames[6]).items.at(-1)).toMatchObject({ id: '1', state: 'found' });
    expect(stackOf(frames[7]).items.at(-1)).toMatchObject({ id: '1', exit: true });
    expect(sOf(frames[5]).pointers).toEqual([{ name: 'i', index: 2, primary: true }]);
    expect(frames.at(-1)).toMatchObject({
      result: true,
      keyMoment: { label: 'All matched' },
      counter: { label: 'characters read', value: 6 },
    });
    expect(frames[8]?.vars).toEqual([
      ['s', '"([]{})"'],
      ['i', 3],
      ['ch', '{'],
      ['stack', '["("]'],
    ]);
  });

  it('Example 2: a mismatch rejects both and stops', () => {
    const frames = stack({ s: '[{]}' });
    const km = frames.find((f) => f.keyMoment)!;
    expect(km).toMatchObject({
      step: 'check-top',
      keyMoment: { label: 'Mismatch' },
      narration: "] can't close the { on top: wrong kind.",
    });
    expect(stackOf(km).items.at(-1)?.state).toBe('rejected');
    expect(sOf(km).cells.map((c) => c.state)).toEqual(['done', 'rejected', 'rejected', 'default']);
    expect(frames.slice(-2).map((f) => f.step)).toEqual(['fail', 'return']);
    expect(frames.at(-1)?.result).toBe(false);
  });

  it('Example 3: leftover openers are rejected as "Unclosed opener"', () => {
    const last = stack({ s: '((' }).at(-1)!;
    expect(last).toMatchObject({ step: 'return', result: false, keyMoment: { label: 'Unclosed opener' } });
    expect(stackOf(last).items.map((i) => i.state)).toEqual(['rejected', 'rejected']);
    expect(last.narration).toBe('( at 0 and ( at 1 are never closed: return false.');
  });

  it('a closer on an empty stack flies to the "top" tag', () => {
    const km = stack({ s: ']' }).find((f) => f.keyMoment)!;
    expect(km.effects).toEqual([
      { kind: 'fly', from: { panel: 's', id: '0' }, to: { panel: 'stack', id: '~top' }, label: ']' },
    ]);
    expect(km.narration).toBe('] has nothing to close: the stack is empty.');
  });

  it('empty input (EC-7) is init then return true', () => {
    const frames = stack({ s: '' });
    expect(frames.map((f) => f.step)).toEqual(['init', 'return']);
    expect(frames.at(-1)?.result).toBe(true);
  });
});

describe('valid-parentheses remove-pairs trace (signature: collapse until stuck)', () => {
  it('Example 1: pairs collapse out over two passes, then "Empty: everything matched"', () => {
    const frames = removePairs({ s: '([]{})' });
    const removes = frames.filter((f) => f.step === 'remove');
    expect(removes).toHaveLength(3);
    const first = sOf(removes[0]);
    expect(first.cells.filter((c) => c.exit).map((c) => c.id)).toEqual(['1', '2']);
    expect(text(first)).toBe('({})');
    expect(frames.filter((f) => f.step === 'pass-done').map((f) => f.keyMoment?.label ?? null)).toEqual([
      null,
      null,
      'Empty: everything matched',
    ]);
    const last = frames.at(-1)!;
    expect(last).toMatchObject({ result: true, keyMoment: { label: 'Same answer, more work' } });
    expect(last.compare).toEqual({
      mine: 7,
      optimal: 6,
      mineLabel: 'Remove pairs · 7 characters',
      optimalLabel: 'Stack · 6 characters',
    });
  });

  it('Example 2: nothing collapses, "Stuck: nothing left to remove"', () => {
    const frames = removePairs({ s: '[{]}' });
    expect(frames.some((f) => f.step === 'remove')).toBe(false);
    const stuck = frames.find((f) => f.keyMoment?.label === 'Stuck: nothing left to remove');
    expect(stuck?.narration).toBe('Pass 1 removed nothing: "[{]}" is stuck.');
    expect(frames.at(-1)?.compare).toMatchObject({ mine: 4, optimal: 3 });
  });

  it('scans with a window band; the first check of a pass reads two characters', () => {
    const scan = removePairs({ s: '((' }).find((f) => f.step === 'scan')!;
    expect(sOf(scan).ranges).toEqual([{ from: 0, to: 1, state: 'range' }]);
    expect(scan.counter).toEqual({ label: 'characters scanned', value: 2 });
  });

  it('one pass with nothing to remove reads exactly len(s) characters (one per window step)', () => {
    for (const s of ['[{]}', '((((', '([{', '}{', '((', ')(}{][']) {
      const frames = removePairs({ s });
      expect(frames.filter((f) => f.step === 'pass-done')).toHaveLength(1);
      expect(frames.at(-1)?.counter.value).toBe(s.length);
    }
    const scans = removePairs({ s: '[{]}' })
      .filter((f) => f.step === 'scan')
      .map((f) => f.counter.value);
    expect(scans).toEqual([2, 3, 4]);
  });

  it('every example costs at least the stack, and more on Examples 1 and 2 (truthful "more work")', () => {
    const cost = (s: string) => removePairs({ s }).at(-1)!.compare!;
    expect(cost('([]{})').mine).toBeGreaterThan(cost('([]{})').optimal);
    expect(cost('[{]}').mine).toBeGreaterThan(cost('[{]}').optimal);
    // "((": one stuck pass reads both characters, as does the stack: equal work, never less.
    expect(cost('((')).toMatchObject({ mine: 2, optimal: 2 });
  });

  it('empty input (EC-7): init, one pass, return true', () => {
    expect(removePairs({ s: '' }).map((f) => f.step)).toEqual(['init', 'pass-done', 'return']);
  });
});

describe('valid-parentheses inputs (EN-21, EC-7)', () => {
  const v = validParentheses.inputs.validate;
  it('accepts brackets up to 16 and the empty string; rejects other characters with the §9 message', () => {
    expect(v({ s: '' })).toEqual({ ok: true });
    expect(v({ s: '([]{})((((()))))' })).toEqual({ ok: true });
    expect(v({ s: '(a)' })).toEqual({ ok: false, errors: { s: 'Use only the characters ( ) [ ] { }' } });
    expect(v({ s: '( )' })).toEqual({ ok: false, errors: { s: MESSAGES.chars } });
    expect(v({ s: '<>' })).toEqual({ ok: false, errors: { s: MESSAGES.chars } });
    expect(v({ s: '()'.repeat(9) })).toEqual({ ok: false, errors: { s: MESSAGES.length } });
    expect(v({ s: 3 })).toMatchObject({ ok: false });
    expect(v(null)).toMatchObject({ ok: false });
  });

  it('random inputs are valid, deterministic, and mix true and false answers', () => {
    const answers = new Set<unknown>();
    for (let seed = 1; seed <= 300; seed++) {
      const input = validParentheses.inputs.randomValid(seed);
      expect(v(input)).toEqual({ ok: true });
      answers.add(validParentheses.reference(input));
    }
    expect(answers).toEqual(new Set([true, false]));
    expect(validParentheses.inputs.randomValid(9)).toEqual(validParentheses.inputs.randomValid(9));
  });
});

describe('valid-parentheses reference and result details', () => {
  it.each([
    ['', true],
    ['()', true],
    ['([]{})', true],
    ['{[()()]}', true],
    ['[{]}', false],
    ['((', false],
    [']', false],
    ['())(', false],
    ['}{', false],
  ])('%j → %s', (s, want) => {
    expect(validParentheses.reference({ s })).toBe(want);
  });

  it('explains the result', () => {
    expect(validParenthesesDetails('([]{})')).toEqual(['all 3 pairs matched']);
    expect(validParenthesesDetails('')).toEqual(['empty string: nothing to match']);
    expect(validParenthesesDetails('[{]}')).toEqual(["index 2: ] can't close {"]);
    expect(validParenthesesDetails(']')).toEqual(['index 0: ] has nothing to close']);
    expect(validParenthesesDetails('((')).toEqual(['never closed: ( at 0 and ( at 1']);
  });
});
