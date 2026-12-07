// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { chance, distinctInts, intArray, mulberry32, pick, randInt, seedList, shuffle } from './random';

describe('mulberry32', () => {
  it('returns the same sequence for the same seed', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const xs = Array.from({ length: 20 }, () => a());
    expect(Array.from({ length: 20 }, () => b())).toEqual(xs);
  });

  it('returns different sequences for different seeds', () => {
    expect(mulberry32(1)()).not.toEqual(mulberry32(2)());
  });

  it('stays in [0, 1)', () => {
    const r = mulberry32(7);
    for (let i = 0; i < 5000; i++) {
      const x = r();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it('matches the reference mulberry32 output for seed 1', () => {
    // First value of the canonical mulberry32 for seed 1.
    expect(mulberry32(1)()).toBeCloseTo(0.6270739405881613, 12);
  });
});

describe('helpers', () => {
  it('randInt covers both bounds and nothing outside', () => {
    const r = mulberry32(3);
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) seen.add(randInt(r, -2, 2));
    expect([...seen].sort((a, b) => a - b)).toEqual([-2, -1, 0, 1, 2]);
  });

  it('randInt rejects an empty or non-integer range', () => {
    const r = mulberry32(3);
    expect(() => randInt(r, 3, 2)).toThrow(RangeError);
    expect(() => randInt(r, 0.5, 2)).toThrow(RangeError);
  });

  it('pick, shuffle, distinctInts, intArray, chance', () => {
    const r = mulberry32(9);
    expect(['a', 'b', 'c']).toContain(pick(r, ['a', 'b', 'c']));
    expect(() => pick(r, [])).toThrow(RangeError);
    expect(shuffle(r, [1, 2, 3, 4, 5]).sort()).toEqual([1, 2, 3, 4, 5]);
    const d = distinctInts(r, 5, 0, 9);
    expect(new Set(d).size).toBe(5);
    expect(d.every((x) => x >= 0 && x <= 9)).toBe(true);
    expect(() => distinctInts(r, 11, 0, 9)).toThrow(RangeError);
    const arr = intArray(r, 6, -1, 1);
    expect(arr).toHaveLength(6);
    expect(typeof chance(r, 0.5)).toBe('boolean');
    expect(chance(r, 0)).toBe(false);
    expect(chance(r, 1)).toBe(true);
  });

  it('seedList gives count consecutive seeds', () => {
    expect(seedList(3)).toEqual([1, 2, 3]);
    expect(seedList(2, 10)).toEqual([10, 11]);
    expect(seedList(200)).toHaveLength(200);
  });
});
