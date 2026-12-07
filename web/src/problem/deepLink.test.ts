import { describe, expect, it } from 'vitest';
import {
  SHARED_INPUT_NOTICE,
  decodeInput,
  encodeInput,
  linkParams,
  parseDeepLink,
  pickInput,
  shareUrl,
  type DeepLinkContext,
} from './deepLink';

const ctx: DeepLinkContext = {
  approaches: [
    { key: 'brute-force', isDefault: false },
    { key: 'hash-map', isDefault: true },
  ],
  revealed: false,
  storedLang: null,
  exampleCount: 3,
  inputNames: ['nums', 'target'],
  acceptInput: (i: Record<string, unknown>) => Array.isArray(i.nums),
};
const parse = (q: string, over: Partial<DeepLinkContext> = {}) =>
  parseDeepLink(new URLSearchParams(q), { ...ctx, ...over });

describe('parseDeepLink (FR-49, EC-2)', () => {
  it('reads every parameter', () => {
    const s = parse('view=solution&approach=brute-force&lang=typescript&ex=3&frame=7');
    expect(s).toMatchObject({
      stage: 2,
      markRevealed: true,
      approach: 'brute-force',
      lang: 'typescript',
      selection: { kind: 'example', idx: 2 },
      frame: '7',
      notice: null,
    });
  });

  it('falls back: unknown view → revealed state, approach → default, lang → stored else Python, ex → 1', () => {
    expect(parse('view=x&approach=nope&lang=java&ex=4')).toMatchObject({
      stage: 1,
      markRevealed: false,
      approach: 'hash-map',
      lang: 'python',
      selection: { kind: 'example', idx: 0 },
    });
    expect(parse('', { revealed: true }).stage).toBe(2);
    expect(parse('view=problem', { revealed: true }).stage).toBe(1);
    expect(parse('', { storedLang: 'javascript' }).lang).toBe('javascript');
    expect(parse('ex=0').selection).toEqual({ kind: 'example', idx: 0 });
    expect(parse('ex=2.5').selection).toEqual({ kind: 'example', idx: 0 });
    expect(parse('ex=abc').selection).toEqual({ kind: 'example', idx: 0 });
  });

  it('decodes a valid `in` and rejects a broken one with the notice', () => {
    const input = { nums: [2, 7], target: 9 };
    expect(parse(`in=${encodeInput(input)}`).selection).toEqual({ kind: 'custom', input });
    for (const bad of ['%%%', 'bm90IGpzb24', encodeInput({ target: 9 }), 'W10']) {
      const s = parse(`in=${bad}`);
      expect(s.selection).toEqual({ kind: 'example', idx: 0 });
      expect(s.notice).toBe(SHARED_INPUT_NOTICE);
    }
  });

  it('rebuilds a decoded `in` from the io input names only', () => {
    const raw = encodeInput({
      nums: [2, 7],
      target: 9,
      extra: 'x',
      ['__proto__' as string]: { polluted: true },
    } as never);
    const s = parse(`in=${raw}`);
    expect(s.selection).toEqual({ kind: 'custom', input: { nums: [2, 7], target: 9 } });
    expect(Object.keys((s.selection as { input: object }).input)).toEqual(['nums', 'target']);
    expect(pickInput({ target: 1 }, ['nums', 'target'])).toEqual({ target: 1 });
  });

  it('round-trips unicode and rejects non-objects', () => {
    expect(decodeInput(encodeInput({ s: '([)]→' }))).toEqual({ s: '([)]→' });
    expect(decodeInput(encodeInput([1] as never))).toBeNull();
    expect(decodeInput('')).toBeNull();
  });
});

describe('linkParams / shareUrl', () => {
  it('writes view, approach, lang and ex or in; the share URL adds the frame', () => {
    const base = { stage: 2 as const, approach: 'hash-map', lang: 'python' as const };
    expect(linkParams({ ...base, selection: { kind: 'example', idx: 1 } }).toString()).toBe(
      'view=solution&approach=hash-map&lang=python&ex=2',
    );
    const custom = linkParams({ ...base, stage: 1, selection: { kind: 'custom', input: { nums: [1, 2], target: 3 } } });
    expect(custom.get('view')).toBe('problem');
    expect(decodeInput(custom.get('in')!)).toEqual({ nums: [1, 2], target: 3 });
    expect(shareUrl('https://x.test', 'two-sum', { ...base, selection: { kind: 'example', idx: 0 }, frame: 12 })).toBe(
      'https://x.test/p/two-sum?view=solution&approach=hash-map&lang=python&ex=1&frame=12',
    );
  });
});
