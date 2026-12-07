/**
 * Seeded PRNG helpers (D-007). `inputs.randomValid(seed)` uses these so the 200 random inputs of EN-13/EN-22 are
 * the same on every run.
 */

/** A function returning floats in [0, 1). */
export type Rng = () => number;

/** mulberry32: small, fast, 32-bit state. Same seed → same sequence. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [min, max], both inclusive. */
export function randInt(rng: Rng, min: number, max: number): number {
  if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
    throw new RangeError(`randInt: invalid range [${min}, ${max}]`);
  }
  return min + Math.floor(rng() * (max - min + 1));
}

/** true with probability p. */
export function chance(rng: Rng, p: number): boolean {
  return rng() < p;
}

/** One element of a non-empty list. */
export function pick<T>(rng: Rng, items: readonly T[]): T {
  if (items.length === 0) throw new RangeError('pick: empty list');
  return items[Math.floor(rng() * items.length)] as T;
}

/** A shuffled copy (Fisher–Yates). */
export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** `count` distinct integers from [min, max] in random order. */
export function distinctInts(rng: Rng, count: number, min: number, max: number): number[] {
  const size = max - min + 1;
  if (count > size || count < 0) throw new RangeError(`distinctInts: cannot pick ${count} from ${size}`);
  const pool = Array.from({ length: size }, (_, i) => min + i);
  return shuffle(rng, pool).slice(0, count);
}

/** `length` integers from [min, max] (repeats allowed). */
export function intArray(rng: Rng, length: number, min: number, max: number): number[] {
  return Array.from({ length }, () => randInt(rng, min, max));
}

/** The seeds used for the random-input checks: base, base+1, …, base+count−1. */
export function seedList(count: number, base = 1): number[] {
  return Array.from({ length: count }, (_, i) => base + i);
}
