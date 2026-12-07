/**
 * /security-audit (S26), browser side: hostile deep links (`in=`, FR-49), custom input text, tampered localStorage
 * and content text must be handled as data: no throw, no prototype pollution, no HTML (NFR-5, EC-2).
 */
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { InlineCode } from '@/problem/InlineCode';
import { decodeInput, encodeInput, parseDeepLink, pickInput, SHARED_INPUT_NOTICE } from '@/problem/deepLink';
import { parseInt1, parseIntList, parsePairs, parseTree } from '@/problem/inputs/parse';
import { loadProblemModule, problemLoaders } from '@/viz/problems';
import type { ProblemInput } from '@/viz/engine/types';
import { parseSet } from './storage';

const b64url = (s: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(s)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

function expectNoPollution() {
  const probe = {} as Record<string, unknown>;
  expect(probe.polluted).toBeUndefined();
  expect(probe.isAdmin).toBeUndefined();
  expect(Object.prototype).not.toHaveProperty('polluted');
  expect(Array.prototype).not.toHaveProperty('polluted');
}

afterEach(() => {
  expectNoPollution();
});

describe('deep link `in=` (FR-49) with hostile JSON', () => {
  const POLLUTERS = [
    '{"__proto__":{"polluted":true},"nums":[2,7],"target":9}',
    '{"constructor":{"prototype":{"polluted":true}},"nums":[2,7],"target":9}',
    '{"nums":{"__proto__":{"polluted":true},"length":2,"0":2,"1":7},"target":9}',
    '{"nums":[2,7],"target":9,"__proto__":[]}',
  ];

  it.each(POLLUTERS)('decode + pick never pollutes prototypes and keeps only the input names: %s', (json) => {
    const decoded = decodeInput(b64url(json));
    expect(decoded).not.toBeNull();
    const picked = pickInput(decoded!, ['nums', 'target']);
    expect(Object.keys(picked).every((k) => k === 'nums' || k === 'target')).toBe(true);
    expect(Object.getPrototypeOf(picked)).toBe(Object.prototype);
  });

  it('inherited names (toString, constructor) are never picked from the prototype', () => {
    const picked = pickInput({} as ProblemInput, ['toString', 'constructor', 'hasOwnProperty']);
    expect(picked).toEqual({});
  });

  it.each([
    ['not base64url', '%%%<script>'],
    ['over the 4000-character cap', 'A'.repeat(4001)],
    ['an array', b64url('[1,2,3]')],
    ['a string', b64url('"x"')],
    ['null', b64url('null')],
    ['invalid UTF-8', btoa('\xff\xfe\xfd').replace(/=+$/, '')],
    ['truncated JSON', b64url('{"nums":[1,2')],
  ])('%s → null, never a throw', (_name, raw) => {
    expect(decodeInput(raw)).toBeNull();
  });

  it('deeply nested JSON inside the cap decodes without a stack overflow and is rejected later', () => {
    const deep = `{"nums":${'['.repeat(1400)}${']'.repeat(1400)},"target":1}`;
    const raw = b64url(deep);
    expect(raw.length).toBeLessThanOrEqual(4000);
    expect(() => decodeInput(raw)).not.toThrow();
  });

  it('parseDeepLink: a hostile `in` falls back to Example 1 with the notice', () => {
    const ctx = {
      approaches: [{ key: 'a', isDefault: true }],
      revealed: false,
      storedLang: '<img src=x onerror=alert(1)>',
      exampleCount: 2,
      inputNames: ['nums', 'target'],
      acceptInput: () => false,
    };
    for (const raw of [POLLUTERS[0]!, '[]', 'x'.repeat(10_000)]) {
      const params = new URLSearchParams({ view: 'solution', in: raw.startsWith('{') ? b64url(raw) : raw });
      const s = parseDeepLink(params, ctx);
      expect(s.selection).toEqual({ kind: 'example', idx: 0 });
      expect(s.notice).toBe(SHARED_INPUT_NOTICE);
      expect(s.lang).toBe('python');
    }
    const s = parseDeepLink(new URLSearchParams({ approach: '__proto__', lang: 'constructor', ex: '1e3' }), ctx);
    expect(s.approach).toBe('a');
    expect(s.selection).toEqual({ kind: 'example', idx: 0 });
  });
});

describe('every problem’s input validator (EN-21) on hostile values', () => {
  // `[]` is left out: an empty list or tree is a valid input for some problems.
  const HOSTILE: unknown[] = [
    1e308,
    -1e308,
    Infinity,
    Number.NaN,
    2 ** 53 + 1,
    1.5,
    -0.000001,
    '1',
    '<script>alert(1)</script>',
    'x'.repeat(100_000),
    true,
    null,
    {},
    { __proto__: { polluted: true } },
    [[[[[[1]]]]]],
    Array.from({ length: 100_000 }, () => 1),
    [1e308, -1e308],
    ['a', 'b'],
    [null, null],
    [{}, {}],
    ['1'.repeat(1000)],
  ];

  it.each(Object.keys(problemLoaders))('%s: never throws, rejects every hostile value', async (slug) => {
    const mod = (await loadProblemModule(slug))!;
    const validate = mod.inputs.validate!;
    expect(validate).toBeTypeOf('function');
    const valid = mod.inputs.randomValid(1);
    expect(validate(valid).ok).toBe(true);
    for (const name of Object.keys(valid)) {
      for (const bad of HOSTILE) {
        const input = { ...valid, [name]: bad };
        let result: ReturnType<typeof validate> | undefined;
        expect(() => (result = validate(input)), `${slug}.${name} = ${String(bad).slice(0, 40)}`).not.toThrow();
        expect(result!.ok, `${slug}.${name} = ${JSON.stringify(bad)?.slice(0, 60)}`).toBe(false);
      }
    }
    for (const bad of [null, undefined, 42, 'x', [], {}]) expect(() => validate(bad)).not.toThrow();
    // A decoded link round-trips only the module's own names.
    expect(decodeInput(encodeInput(valid))).toEqual(valid);
  });
});

describe('custom input text parsing (§7.5) treats input as data', () => {
  it.each(['9999999999', '1e9', '0x10', '1.5', 'Infinity', 'NaN', '__proto__', '<b>1</b>', '1; alert(1)', ''])(
    'int field rejects %j',
    (t) => {
      expect(parseInt1(t).ok).toBe(false);
    },
  );

  it('lists and trees reject huge, non-integer or injected entries; never throw on very long text', () => {
    for (const t of ['1, 2, 99999999999', '1, 1e3', '[1, {"__proto__":1}]', '1,,2', `${'1,'.repeat(200_000)}x`]) {
      expect(parseIntList(t).ok).toBe(false);
      expect(parseTree(t).ok).toBe(false);
    }
    expect(parseTree('[null, 1]').ok).toBe(false);
    expect(parsePairs([['1', '__proto__']]).ok).toBe(false);
    expect(parseIntList(`[${'7, '.repeat(50_000)}7]`).ok).toBe(true); // limits are the validator's job (EN-21)
  });
});

describe('tampered localStorage', () => {
  it.each([
    '{"__proto__":{"polluted":true}}',
    '[{"__proto__":{"polluted":true}}, "two-sum"]',
    'not json',
    '[',
    '"two-sum"',
    'null',
    '123',
    `[${'1,'.repeat(10_000)}"ok"]`,
  ])('parseSet(%j) reads only string entries, never throws', (raw) => {
    const out = parseSet(raw);
    expect(Array.isArray(out)).toBe(true);
    expect(out.every((v) => typeof v === 'string')).toBe(true);
  });
});

describe('content text is rendered as text, never HTML (NFR-5)', () => {
  it('InlineCode keeps markup in backticks and outside them as literal text', () => {
    const text = 'Use `<img src=x onerror=alert(1)>` and <script>alert(1)</script> or <b>bold</b>';
    const { container } = render(
      <p>
        <InlineCode text={text} />
      </p>,
    );
    expect(container.querySelector('img, script, b')).toBeNull();
    expect(container.textContent).toBe(text.replace(/`/g, ''));
    expect(container.querySelectorAll('code')).toHaveLength(1);
  });
});
