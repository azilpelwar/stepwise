import { describe, expect, it } from 'vitest';
import {
  FORMAT,
  gridFromValue,
  gridValue,
  pairsOf,
  parseInt1,
  parseIntList,
  parsePairs,
  parseTree,
  textOf,
} from './parse';

describe('custom input parsing (§7.5)', () => {
  it('int', () => {
    expect(parseInt1(' -12 ')).toEqual({ ok: true, value: -12 });
    expect(parseInt1('1.5')).toEqual({ ok: false, error: FORMAT.int });
    expect(parseInt1('')).toEqual({ ok: false, error: FORMAT.int });
  });
  it('int[] and list (brackets optional, empty allowed)', () => {
    expect(parseIntList('3, 8,11 ,5')).toEqual({ ok: true, value: [3, 8, 11, 5] });
    expect(parseIntList('[1,2]')).toEqual({ ok: true, value: [1, 2] });
    expect(parseIntList('  ')).toEqual({ ok: true, value: [] });
    expect(parseIntList('1,,2')).toEqual({ ok: false, error: FORMAT.intList });
    expect(parseIntList('1, x')).toEqual({ ok: false, error: FORMAT.intList });
  });
  it('tree (level order with null)', () => {
    expect(parseTree('[5,3,8,null,4]')).toEqual({ ok: true, value: [5, 3, 8, null, 4] });
    expect(parseTree('[]')).toEqual({ ok: true, value: [] });
    expect(parseTree('[null, 1]')).toEqual({ ok: false, error: FORMAT.tree });
    expect(parseTree('[1, nil]')).toEqual({ ok: false, error: FORMAT.tree });
  });
  it('int[][] rows', () => {
    expect(
      parsePairs([
        ['1', '0'],
        ['2', ' 3'],
      ]),
    ).toEqual({
      ok: true,
      value: [
        [1, 0],
        [2, 3],
      ],
    });
    expect(parsePairs([['1', '']])).toEqual({ ok: false, error: FORMAT.pairs });
    expect(pairsOf([[9, 11]])).toEqual([['9', '11']]);
  });
  it('grid as row strings', () => {
    expect(
      gridValue([
        [1, 0],
        [0, 1],
      ]),
    ).toEqual(['10', '01']);
    expect(gridFromValue(['110', '001'])).toEqual([
      [1, 1, 0],
      [0, 0, 1],
    ]);
    expect(gridFromValue(undefined)).toEqual([[0]]);
  });
  it('text of a value', () => {
    expect(textOf('int[]', [1, 2])).toBe('1, 2');
    expect(textOf('tree', [1, null, 2])).toBe('[1, null, 2]');
    expect(textOf('int', 7)).toBe('7');
    expect(textOf('string', '()')).toBe('()');
  });
});
