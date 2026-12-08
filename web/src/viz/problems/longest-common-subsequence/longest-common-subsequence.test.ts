// @vitest-environment node
import { describe, expect, it } from 'vitest';
import '../../engine/schemas';
import { checkSignatures } from '../../engine/checks';
import { validatePanel } from '../../engine/schemas/registry';
import { assertProblemChecks } from '../../engine/testing';
import type { Frame } from '../../engine/types';
import lcs from './index';
import { MESSAGES } from './inputs';
import { crossingPairs, lcsTable, matchedPairs } from './model';
import type { LcsStringsState, LcsTableState } from './schemas';
import { memoryCells } from './two-row.trace';

const watchOut = "Characters must keep their order in both strings, but don't have to be next to each other.";
const ex1 = { text1: 'flower', text2: 'follow' };
const approaches = Object.entries(lcs.approaches).map(([key, a]) => ({ key, ...a }));
const stringsOf = (f: { panels: Record<string, unknown> } | undefined) => f?.panels.strings as LcsStringsState;
const tableOf = (f: { panels: Record<string, unknown> } | undefined) => f?.panels.dp as LcsTableState;

describe('longest-common-subsequence problem checks (EN-8, EN-13–EN-15, EN-22, EN-24–EN-26)', () => {
  it('passes every engine check on the examples and 200 seeded random inputs', () => {
    const report = assertProblemChecks({
      slug: lcs.slug,
      approaches,
      explainer: lcs.explainer,
      reference: lcs.reference,
      inputs: lcs.inputs,
      orderInsensitive: lcs.orderInsensitive,
      leadPanel: lcs.leadPanel,
    });
    expect(report.stats.examples).toBe(3);
    expect(report.stats.randomInputs).toBe(200);
  });

  it('declares two different signatures (VS-41: motions and counter differ)', () => {
    expect(checkSignatures(approaches)).toEqual([]);
    expect(lcs.approaches['dp-table']!.counterLabel).toBe('cells filled');
    expect(lcs.approaches['two-row']!.counterLabel).toBe('cells kept in memory');
  });

  it('random inputs include empty strings and stay within the limits', () => {
    let empty = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const input = lcs.inputs.randomValid(seed);
      expect(lcs.inputs.validate(input)).toEqual({ ok: true });
      if (input.text1 === '' || input.text2 === '') empty++;
    }
    expect(empty).toBeGreaterThan(0);
    expect(lcs.inputs.randomValid(7)).toEqual(lcs.inputs.randomValid(7));
  });
});

describe('longest-common-subsequence model', () => {
  it('fills the table and walks back to a non-crossing answer', () => {
    expect(lcsTable('flower', 'follow')[6]![6]).toBe(4);
    const pairs = matchedPairs('flower', 'follow');
    expect(pairs.map(([a]) => 'flower'[a]).join('')).toBe('flow');
    for (let k = 1; k < pairs.length; k++) {
      expect(pairs[k]![0]).toBeGreaterThan(pairs[k - 1]![0]);
      expect(pairs[k]![1]).toBeGreaterThan(pairs[k - 1]![1]);
    }
    expect(crossingPairs('kiwi', 'plum', [])).toBeNull();
    expect(crossingPairs('flower', 'follow', pairs)).not.toBeNull();
  });
});

describe('longest-common-subsequence explainer', () => {
  const frames = lcs.explainer({
    input: ex1,
    expected: 4,
    scenario: {
      icon: 'keyboard',
      title: 'How much of a typo survives',
      story: 'x',
      mapping: [
        ['text1', 'the word you meant'],
        ['text2', 'the word you typed'],
        ['answer', 'letters'],
      ],
      narration: { goal: 'G', answer: 'A', watchOut: 'W' },
    },
    watchOut,
  });

  it('plays Input → Goal → Answer → Watch out with scenario labels', () => {
    expect(frames.map((f) => f.chapter)).toEqual(['input', 'input', 'goal', 'answer', 'answer', 'watch-out']);
    expect(frames[0]?.narration).toBe('text1 is the word you meant: "flower", 6 characters.');
    expect(stringsOf(frames[0]).top.label).toBe('text1 · the word you meant');
    expect(stringsOf(frames[0]).bottom.label).toBe('text2 · the word you typed');
    expect(frames[2]?.narration).toBe('G');
    expect(frames[2]?.goal).toBe('longest shared sequence = ?');
  });

  it('answers with found characters joined by lines that never cross', () => {
    const s = stringsOf(frames[3]);
    expect(s.links.every((l) => l.state === 'found')).toBe(true);
    expect(s.links.map((l) => 'flower'[l.from]).join('')).toBe('flow');
    for (let k = 1; k < s.links.length; k++) {
      expect(s.links[k]!.from).toBeGreaterThan(s.links[k - 1]!.from);
      expect(s.links[k]!.to).toBeGreaterThan(s.links[k - 1]!.to);
    }
    expect(s.top.cells.filter((c) => c.state === 'found')).toHaveLength(4);
    expect(frames[4]?.output).toBe(4);
    expect(frames[4]?.narration).toBe('A');
  });

  it('watch out: two crossing lines, rejected, "order must be kept"', () => {
    const s = stringsOf(frames[5]);
    expect(s.links).toHaveLength(2);
    expect(s.links.every((l) => l.state === 'rejected')).toBe(true);
    expect(s.links[0]?.label).toBe('order must be kept');
    const [p, q] = s.links;
    expect((p!.from - q!.from) * (p!.to - q!.to)).toBeLessThan(0);
    expect(frames[5]?.narration).toBe('W');
  });

  it('reads correctly without a scenario, also with nothing in common or empty strings (EC-7, EC-23)', () => {
    const none = lcs.explainer({ input: { text1: 'kiwi', text2: 'plum' }, expected: 0, scenario: null, watchOut });
    expect(none[0]?.narration).toBe('text1 = "kiwi", 4 characters.');
    expect(none[3]?.narration).toBe('No character of text1 appears in text2, so not a single line can be drawn.');
    expect(none.at(-1)?.chapter).toBe('watch-out');
    const empty = lcs.explainer({ input: { text1: '', text2: '' }, expected: 0, scenario: null, watchOut });
    expect(empty[0]?.narration).toBe('text1 is empty: no characters at all.');
    expect(empty.find((f) => f.output !== undefined)?.output).toBe(0);
  });
});

describe('longest-common-subsequence 2-D table trace (signature: fill the table, then walk back)', () => {
  const frames = lcs.approaches['dp-table']!.trace(ex1);

  it('fills every cell once with dependency arrows (diagonal on a match, else up and left)', () => {
    expect(frames[0]?.step).toBe('init');
    expect(frames.filter((f) => f.step === 'loop')).toHaveLength(6);
    const fills = frames.filter((f) => f.step === 'match' || f.step === 'skip');
    expect(fills).toHaveLength(36);
    const firstMatch = fills.find((f) => f.step === 'match') as Frame;
    expect(firstMatch.keyMoment).toEqual({ label: 'Match: diagonal + 1' });
    expect(tableOf(firstMatch).arrows).toEqual([{ from: '0,0', to: '1,1', state: 'found' }]);
    expect(firstMatch.narration).toBe("'f' = 'f': one more shared character. dp[1][1] = dp[0][0] + 1 = 1.");
    const skip = fills.find((f) => f.step === 'skip') as Frame;
    expect(
      tableOf(skip)
        .arrows.map((a) => a.from)
        .sort(),
    ).toEqual(['0,2', '1,1']);
    expect(tableOf(skip).arrows.filter((a) => a.state === 'found')).toHaveLength(1);
    expect(frames.find((f) => f.step === 'return')?.counter).toEqual({ label: 'cells filled', value: 36 });
  });

  it('walks back from the corner: the path lights up and matches turn found in both strings', () => {
    const corner = frames.find((f) => f.keyMoment?.label === 'Answer in the corner') as Frame;
    expect(corner.step).toBe('backtrack');
    expect(tableOf(corner).rows[6]!.cells[6]).toMatchObject({ value: 4, state: 'active' });
    const last = frames.at(-1) as Frame;
    expect(last.step).toBe('return');
    expect(last.result).toBe(4);
    const s = stringsOf(last);
    expect(s.links.filter((l) => l.state === 'found')).toHaveLength(4);
    expect(tableOf(last).paths[0]?.state).toBe('found');
    expect(
      tableOf(last)
        .rows.flatMap((r) => r.cells)
        .filter((c) => c.state === 'found').length,
    ).toBeGreaterThanOrEqual(4);
  });

  it('empty strings give a short valid trace ending on return 0 (EC-7)', () => {
    const cases: Array<[{ text1: string; text2: string }, string[]]> = [
      [{ text1: '', text2: '' }, ['init', 'backtrack', 'return']],
      [{ text1: '', text2: 'xy' }, ['init', 'backtrack', 'return']],
      [{ text1: 'ab', text2: '' }, ['init', 'loop', 'loop', 'backtrack', 'return']],
    ];
    for (const [input, steps] of cases) {
      const f = lcs.approaches['dp-table']!.trace(input);
      expect(f.map((x) => x.step)).toEqual(steps);
      expect(f.at(-1)?.result).toBe(0);
      for (const x of f) for (const p of Object.values(x.panels)) expect(validatePanel(p)).toMatchObject({ ok: true });
    }
  });
});

describe('longest-common-subsequence two-row trace (signature: only two rows alive)', () => {
  const frames = lcs.approaches['two-row']!.trace(ex1);

  it('never keeps more than two rows; curr rolls up into prev keeping its key', () => {
    for (const f of frames) expect(tableOf(f).rows.length).toBeLessThanOrEqual(2);
    const k = frames.findIndex((f) => f.step === 'roll');
    expect(frames[k]?.keyMoment).toEqual({ label: 'Rows roll' });
    const before = tableOf(frames[k - 1]);
    const after = tableOf(frames[k]);
    expect(before.rows.map((r) => [r.key, r.label])).toEqual([
      ['row-0', 'prev'],
      ['row-1', 'curr'],
    ]);
    expect(after.rows.map((r) => [r.key, r.label])).toEqual([['row-1', 'prev']]);
    expect(after.rows[0]?.cells.map((c) => c.value)).toEqual(before.rows[1]?.cells.map((c) => c.value));
    expect(frames.filter((f) => f.keyMoment?.label === 'Rows roll')).toHaveLength(1);
  });

  it('counts cells kept in memory and ends on "Same answer, less memory" (D-025)', () => {
    expect(Math.max(...frames.map((f) => f.counter.value))).toBe(14);
    const last = frames.at(-1) as Frame;
    expect(last.result).toBe(4);
    expect(last.keyMoment).toEqual({ label: 'Same answer, less memory' });
    expect(last.compare).toEqual({
      mine: 14,
      optimal: 49,
      mineLabel: 'Two rows · 14 cells',
      optimalLabel: '2-D table · 49 cells',
    });
  });

  it('a one-row or empty text1 ends on "Same answer, same memory"', () => {
    expect(memoryCells(1, 3)).toEqual({ twoRows: 8, table: 8 });
    expect(lcs.approaches['two-row']!.trace({ text1: '', text2: 'ab' }).at(-1)?.keyMoment).toEqual({
      label: 'Same answer, same memory',
    });
    expect(lcs.approaches['two-row']!.trace({ text1: '', text2: '' }).map((f) => f.step)).toEqual(['init', 'return']);
  });
});

describe('longest-common-subsequence inputs (EN-21, EC-7)', () => {
  const v = lcs.inputs.validate;
  it('accepts 0–8 lowercase letters per string and rejects the rest with its message', () => {
    expect(v({ text1: '', text2: '' })).toEqual({ ok: true });
    expect(v({ text1: 'abcdefgh', text2: 'z' })).toEqual({ ok: true });
    expect(v({ text1: 'abcdefghi', text2: 'a' })).toEqual({ ok: false, errors: { text1: MESSAGES.length } });
    expect(v({ text1: 'a', text2: 'Abc' })).toEqual({ ok: false, errors: { text2: MESSAGES.chars } });
    // Same wording as P04 (one message for "lowercase letters only" across problems).
    expect(MESSAGES.chars).toBe('Use only lowercase letters a to z.');
    expect(v({ text1: 'a b', text2: 'é' })).toEqual({
      ok: false,
      errors: { text1: MESSAGES.chars, text2: MESSAGES.chars },
    });
    expect(v({ text1: 3, text2: 'a' })).toEqual({ ok: false, errors: { text1: MESSAGES.chars } });
    expect(v(null)).toMatchObject({ ok: false });
  });

  it('result details name one longest subsequence', () => {
    expect(lcs.resultDetails(ex1, 4)).toEqual(['one longest: "flow"']);
    expect(lcs.resultDetails({ text1: 'kiwi', text2: 'plum' }, 0)).toEqual(['no character in common']);
  });
});
