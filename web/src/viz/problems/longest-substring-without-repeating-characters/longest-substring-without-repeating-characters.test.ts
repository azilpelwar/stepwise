// @vitest-environment node
import { describe, expect, it } from 'vitest';
import '../../engine/schemas';
import '../../engine/schemas/hashmap';
import '../../engine/schemas/need';
import '../../engine/schemas/string';
import { checkSignatures, checkTrace } from '../../engine/checks';
import { assertProblemChecks } from '../../engine/testing';
import type { HashMapViewState } from '../../engine/schemas/hashmap';
import type { NeedState } from '../../engine/schemas/need';
import type { StringViewState } from '../../engine/schemas/string';
import type { Frame } from '../../engine/types';
import longestSubstring from './index';
import { MESSAGES } from './inputs';
import { SKIP_DEMO } from './explainer';
import { longestRun, runDetails } from './model';

const WATCH_OUT = "A substring is consecutive. Skipping characters doesn't count.";
const NAMES = { s: ['Aria', 'Blue', 'Blue', 'Coda', 'Dusk', 'Echo', 'Blue'] };
const approaches = Object.entries(longestSubstring.approaches).map(([key, a]) => ({ key, ...a }));
const sOf = (f: { panels: Record<string, unknown> } | undefined) => f?.panels.s as StringViewState;
const mapOf = (f: Frame | undefined, id: string) => f?.panels[id] as HashMapViewState;
const text = (st: StringViewState) => st.cells.map((c) => c.value).join('');
const windowSet = longestSubstring.approaches['window-set']!.trace;
const windowJump = longestSubstring.approaches['window-jump']!.trace;
const ptr = (f: Frame | undefined, name: string) => sOf(f).pointers.find((p) => p.name === name)?.index;

describe('longest-substring problem checks (EN-8, EN-13–EN-15, EN-22, EN-24–EN-26)', () => {
  it('passes every engine check on the examples and 200 seeded random inputs', () => {
    const report = assertProblemChecks({
      slug: longestSubstring.slug,
      approaches,
      explainer: longestSubstring.explainer,
      reference: longestSubstring.reference,
      inputs: longestSubstring.inputs,
      orderInsensitive: longestSubstring.orderInsensitive,
      leadPanel: longestSubstring.leadPanel,
    });
    expect(report.stats.examples).toBe(3);
    expect(report.stats.randomInputs).toBe(200);
  });

  it('declares two different signatures (VS-41): panel sets and motions differ, the counter is shared (§9)', () => {
    expect(checkSignatures(approaches)).toEqual([]);
    expect(longestSubstring.approaches['window-set']!.counterLabel).toBe('pointer moves');
    expect(longestSubstring.approaches['window-jump']!.counterLabel).toBe('pointer moves');
  });

  it('the largest inputs stay valid and under 2,000 frames (EN-5, EC-6)', () => {
    for (const s of ['abcdefghijkl', 'aaaaaaaaaaaa', 'abcdefabcdef', 'abababababab', 'zyxwvutsrqpa']) {
      for (const a of approaches) {
        const frames = a.trace({ s });
        expect(frames.length).toBeLessThan(2000);
        expect(
          checkTrace(frames, {
            declaredPanels: a.panelKinds,
            expected: longestSubstring.reference({ s }),
            counterLabel: a.counterLabel,
          }),
        ).toEqual([]);
      }
    }
  });
});

describe('longest-substring explainer', () => {
  const scenario = {
    icon: 'music',
    title: 'Longest playlist without a repeat',
    story: 'x',
    names: NAMES,
    mapping: [
      ['s', 'the songs in play order'],
      ['answer', 'most songs in a row'],
    ] as Array<[string, string]>,
    narration: { goal: 'G', answer: 'A', watchOut: 'W' },
  };

  it('Example 1: enter with names, repeats marked, found band on "bcde", output 4, then the skipping pick', () => {
    const frames = longestSubstring.explainer({ input: { s: 'abbcdeb' }, expected: 4, scenario, watchOut: WATCH_OUT });
    expect(frames.map((f) => f.chapter)).toEqual(['input', 'input', 'goal', 'answer', 'answer', 'answer', 'watch-out']);
    expect(frames[0]).toMatchObject({ enter: true, narration: 's holds the songs in play order: 7 characters.' });
    expect(sOf(frames[0]).cells.map((c) => c.name)).toEqual(NAMES.s);
    expect(frames[1]?.narration).toBe('Some characters repeat: "b" 3 times.');
    expect(sOf(frames[1]).cells.map((c) => c.state)).toEqual([
      'default',
      'range',
      'range',
      'default',
      'default',
      'default',
      'range',
    ]);
    expect(frames[2]?.goal).toBe('longest consecutive run, no repeats');
    expect(sOf(frames[2]).cells.every((c) => c.state === 'compare')).toBe(true);
    expect(sOf(frames[3]).ranges).toEqual([{ from: 2, to: 5, state: 'found' }]);
    expect(frames[4]?.narration).toBe('Adding "b" at 6 would repeat the "b" at 2, so it can\'t grow.');
    expect(frames[5]).toMatchObject({ output: 4, narration: 'A' });
    const w = frames[6]!;
    expect(w).toMatchObject({ narration: 'W', enter: false });
    expect(sOf(w).cells.map((c) => c.state)).toEqual([
      'rejected',
      'rejected',
      'default',
      'rejected',
      'rejected',
      'rejected',
      'default',
    ]);
    expect(sOf(w).arcs).toEqual([{ from: 1, to: 3, label: 'must be consecutive', state: 'rejected' }]);
  });

  it('Example 2 without a scenario: default narration, the run 2–5, the skipping pick x y z … w', () => {
    const frames = longestSubstring.explainer({
      input: { s: 'xyzxyw' },
      expected: 4,
      scenario: null,
      watchOut: WATCH_OUT,
    });
    expect(frames[2]?.narration).toBe('Find the longest stretch of consecutive characters with no repeats.');
    expect(sOf(frames[3]).ranges).toEqual([{ from: 2, to: 5, state: 'found' }]);
    expect(frames[3]?.narration).toBe('"zxyw", from 2 to 5, has no repeats.');
    expect(frames.find((f) => f.output !== undefined)?.output).toBe(4);
    expect(sOf(frames.at(-1)).arcs).toEqual([{ from: 2, to: 5, label: 'must be consecutive', state: 'rejected' }]);
  });

  it('a string whose distinct letters already sit together uses the demo pick for the watch-out', () => {
    const frames = longestSubstring.explainer({
      input: { s: 'zzzz' },
      expected: 1,
      scenario: null,
      watchOut: WATCH_OUT,
    });
    const w = frames.at(-1)!;
    expect(text(sOf(w))).toBe(SKIP_DEMO);
    expect(w.enter).toBe(true);
    expect(sOf(w).cells.map((c) => c.id)).toEqual(['w0', 'w1', 'w2', 'w3']);
    expect(frames[4]?.narration).toBe('Adding "z" at 1 would repeat the "z" at 0, so it can\'t grow.');
  });

  it('a string with no repeats says it covers all of s', () => {
    const frames = longestSubstring.explainer({
      input: { s: 'abc' },
      expected: 3,
      scenario: null,
      watchOut: WATCH_OUT,
    });
    expect(frames[1]?.narration).toBe('No character appears twice in s.');
    expect(frames[4]?.narration).toBe('It already covers all of s: there is nothing left to add.');
  });

  it('empty input (EC-7) has 6 frames and outputs 0', () => {
    const frames = longestSubstring.explainer({ input: { s: '' }, expected: 0, scenario: null, watchOut: WATCH_OUT });
    expect(frames).toHaveLength(6);
    expect(frames[0]?.narration).toBe('s is empty: there are no characters at all.');
    expect(frames.find((f) => f.output !== undefined)?.output).toBe(0);
  });

  it('custom inputs give 6–20 frames ending on Watch out (FR-14)', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const input = longestSubstring.inputs.randomValid(seed);
      const frames = longestSubstring.explainer({
        input,
        expected: longestSubstring.reference(input),
        scenario: null,
        watchOut: WATCH_OUT,
      });
      expect(frames.length).toBeGreaterThanOrEqual(6);
      expect(frames.length).toBeLessThanOrEqual(20);
      expect(frames.at(-1)?.chapter).toBe('watch-out');
    }
  });
});

describe('longest-substring window-set trace (signature: shrink one step at a time)', () => {
  it('Example 1: a repeat shrinks left one cell per frame, each removed character leaves the set', () => {
    const frames = windowSet({ s: 'abbcdeb' }, { names: NAMES });
    expect(frames.map((f) => f.step)).toEqual([
      'init',
      'extend',
      'add',
      'update-best',
      'extend',
      'add',
      'update-best',
      'extend',
      'shrink',
      'shrink',
      'shrink',
      'add',
      'update-best',
      'extend',
      'add',
      'update-best',
      'extend',
      'add',
      'update-best',
      'extend',
      'add',
      'update-best',
      'extend',
      'shrink',
      'shrink',
      'add',
      'update-best',
      'return',
    ]);
    const repeat = frames[8]!;
    expect(repeat).toMatchObject({
      keyMoment: { label: 'Repeat found' },
      narration: '"b" is already in the window (at 1). Shrink from the left until it is gone.',
    });
    expect(mapOf(repeat, 'window').rows).toEqual([
      { key: 'a', state: 'default' },
      { key: 'b', state: 'rejected' },
    ]);
    // One step per frame: left 1, then 2; the removed character is struck through, then gone.
    expect([ptr(frames[9], 'left'), ptr(frames[10], 'left')]).toEqual([1, 2]);
    expect(mapOf(frames[9], 'window').rows).toEqual([
      { key: 'b', state: 'default' },
      { key: 'a', state: 'rejected' },
    ]);
    expect(mapOf(frames[10], 'window').rows).toEqual([{ key: 'b', state: 'rejected' }]);
    expect(mapOf(frames[11], 'window').rows).toEqual([{ key: 'b', state: 'new' }]);
    expect(sOf(frames[9]).pointers.find((p) => p.name === 'left')?.primary).toBe(true);
    expect(frames[1]?.narration).toBe('Move right to 0: s[0] = "a" (Aria).');
    expect(frames[3]?.keyMoment).toEqual({ label: 'New longest' });
    // The best window stays behind as a ghost band.
    expect(sOf(frames[26]).ranges).toEqual([
      { from: 2, to: 5, state: 'ghost' },
      { from: 3, to: 6, state: 'range' },
    ]);
    expect(frames[16]?.vars).toEqual([
      ['s', '"abbcdeb"'],
      ['left', 2],
      ['right', 4],
      ['best', 2],
      ['window', '{"b", "c"}'],
    ]);
    const last = frames.at(-1)!;
    expect(last).toMatchObject({
      result: 4,
      keyMoment: { label: 'Same answer, more work' },
      counter: { label: 'pointer moves', value: 10 },
    });
    expect(last.compare).toEqual({
      mine: 10,
      optimal: 9,
      mineLabel: 'Window with a set · 10 moves',
      optimalLabel: 'Window with jumps · 9 moves',
    });
    expect(sOf(last).ranges).toEqual([{ from: 2, to: 5, state: 'found' }]);
  });

  it('never costs fewer pointer moves than jumping (truthful "more work")', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const input = longestSubstring.inputs.randomValid(seed);
      const c = windowSet(input).at(-1)!.compare!;
      expect(c.mine).toBeGreaterThanOrEqual(c.optimal);
    }
    expect(windowSet({ s: 'abcdeffedcba' }).at(-1)!.compare).toMatchObject({ mine: 18, optimal: 13 });
  });

  it('Example 2 ties with jumping: keeps the §9 label, and says jumping saves nothing', () => {
    const last = windowSet({ s: 'xyzxyw' }).at(-1)!;
    expect(last.keyMoment).toEqual({ label: 'Same answer, more work' });
    expect(last.compare).toEqual({
      mine: 8,
      optimal: 8,
      mineLabel: 'Window with a set · 8 moves',
      optimalLabel: 'Window with jumps · 8 moves',
    });
    expect(last.narration).toBe('Return 4. That took 8 pointer moves; jumping saves nothing on this input.');
  });

  it('empty input (EC-7) is init then return 0', () => {
    const frames = windowSet({ s: '' });
    expect(frames.map((f) => f.step)).toEqual(['init', 'return']);
    expect(frames.at(-1)).toMatchObject({ result: 0, compare: { mine: 0, optimal: 0 } });
  });
});

describe('longest-substring window-jump trace (signature: jump past the last copy)', () => {
  it('Example 1: lookups fly to lastSeen, a repeat jumps left in one move with an arc', () => {
    const frames = windowJump({ s: 'abbcdeb' }, { names: NAMES });
    expect(frames.slice(0, 14).map((f) => f.step)).toEqual([
      'init',
      'extend',
      'lookup',
      'record',
      'update-best',
      'extend',
      'lookup',
      'record',
      'update-best',
      'extend',
      'lookup',
      'jump',
      'record',
      'update-best',
    ]);
    expect(frames[2]?.effects).toEqual([
      { kind: 'fly', from: { panel: 's', id: '0' }, to: { panel: 'lastSeen', id: '~miss' }, label: 'a' },
    ]);
    expect(mapOf(frames[2], 'lastSeen').miss).toBe('a');
    expect(frames[10]?.effects).toEqual([
      { kind: 'fly', from: { panel: 's', id: '2' }, to: { panel: 'lastSeen', id: 'b' }, label: 'b' },
    ]);
    const jump = frames[11]!;
    expect(jump).toMatchObject({
      keyMoment: { label: 'Jump' },
      narration: 'Jump left from 0 straight to 1 + 1 = 2, past the old "b", in one move.',
    });
    expect(sOf(jump).arcs).toEqual([{ from: 0, to: 2, label: 'jump to 2', state: 'compare' }]);
    expect(ptr(jump, 'left')).toBe(2);
    expect(jump.panels.jump as NeedState).toEqual({ kind: 'need', label: 'jump', equation: 'left = 1 + 1 =', chip: 2 });
    expect(mapOf(frames[12], 'lastSeen').rows.find((r) => r.key === 'b')).toEqual({
      key: 'b',
      value: 2,
      state: 'active',
      name: 'Blue',
    });
    expect(frames[12]?.narration).toBe('Update lastSeen["b"] from 1 to 2.');
    expect(frames[13]?.vars).toEqual([
      ['s', '"abbcdeb"'],
      ['left', 2],
      ['right', 2],
      ['ch', '"b"'],
      ['best', 2],
      ['lastSeen', '{"a": 0, "b": 2}'],
    ]);
    const last = frames.at(-1)!;
    expect(last).toMatchObject({ step: 'return', result: 4, counter: { label: 'pointer moves', value: 9 } });
    expect(last.compare).toBeUndefined();
    expect(frames.filter((f) => f.keyMoment?.label === 'Jump')).toHaveLength(2);
  });

  it('a last copy before left is outside the window: no jump', () => {
    const frames = windowJump({ s: 'abba' });
    const stale = frames.filter((f) => f.step === 'lookup').at(-1)!;
    expect(stale.narration).toBe('"a" was last at 0, before left = 2: already outside the window, so left stays.');
    expect(mapOf(stale, 'lastSeen').rows.find((r) => r.key === 'a')?.state).toBe('done');
    expect(frames.filter((f) => f.step === 'jump')).toHaveLength(1);
    expect(frames.at(-1)?.result).toBe(2);
  });

  it('empty input (EC-7) is init then return 0 with a key moment', () => {
    const frames = windowJump({ s: '' });
    expect(frames.map((f) => f.step)).toEqual(['init', 'return']);
    expect(frames.at(-1)).toMatchObject({ result: 0, keyMoment: { label: 'Empty string: 0' } });
  });
});

describe('longest-substring inputs (EN-21, EC-7)', () => {
  const v = longestSubstring.inputs.validate;
  it('accepts 0–12 lowercase letters; rejects anything else with a specific message', () => {
    expect(v({ s: '' })).toEqual({ ok: true });
    expect(v({ s: 'abcdefghijkl' })).toEqual({ ok: true });
    expect(v({ s: 'abcdefghijklm' })).toEqual({ ok: false, errors: { s: MESSAGES.length } });
    expect(v({ s: 'abC' })).toEqual({ ok: false, errors: { s: 'Use only lowercase letters a to z.' } });
    expect(v({ s: 'a b' })).toEqual({ ok: false, errors: { s: MESSAGES.chars } });
    expect(v({ s: 'é' })).toEqual({ ok: false, errors: { s: MESSAGES.chars } });
    expect(v({ s: 7 })).toMatchObject({ ok: false });
    expect(v(null)).toMatchObject({ ok: false });
  });

  it('random inputs are valid, deterministic, include the empty string and repeats', () => {
    const lengths = new Set<number>();
    for (let seed = 1; seed <= 300; seed++) {
      const input = longestSubstring.inputs.randomValid(seed);
      expect(v(input)).toEqual({ ok: true });
      lengths.add((input.s as string).length);
    }
    expect(lengths.has(0)).toBe(true);
    expect(lengths.has(12)).toBe(true);
    expect(longestSubstring.inputs.randomValid(9)).toEqual(longestSubstring.inputs.randomValid(9));
  });
});

describe('longest-substring reference and result details', () => {
  it.each([
    ['', 0],
    ['q', 1],
    ['zzzz', 1],
    ['abba', 2],
    ['abbcdeb', 4],
    ['xyzxyw', 4],
    ['abcdcfgh', 5],
    ['abcdefghijkl', 12],
  ])('%j → %d', (s, want) => {
    expect(longestSubstring.reference({ s })).toBe(want);
    expect(longestRun(s) ? longestRun(s)!.to - longestRun(s)!.from + 1 : 0).toBe(want);
  });

  it('explains the result', () => {
    expect(runDetails('abbcdeb', 4, NAMES)).toEqual(['index 2 to 5 → "bcde" · Blue to Echo']);
    expect(runDetails('xyzxyw', 4)).toEqual(['index 2 to 5 → "zxyw"']);
    expect(runDetails('zzzz', 1)).toEqual(['index 0 → "z"']);
    expect(runDetails('', 0)).toEqual(['empty string: no run at all']);
    expect(longestSubstring.resultDetails({ s: 'abbcdeb' }, 4, NAMES)).toEqual([
      'index 2 to 5 → "bcde" · Blue to Echo',
    ]);
  });
});
