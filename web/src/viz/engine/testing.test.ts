// @vitest-environment node
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { explain, inputs, reference, traceLoop, tracePairs } from './__fixtures__/sumAll';
import { registerTestSchemas } from './__fixtures__/testSchemas';
import {
  DEFAULT_CONTENT_DIR,
  assertProblemChecks,
  formatViolations,
  runProblemChecks,
  type ProblemCheckOptions,
} from './testing';
import type { Frame, Tracer } from './types';

registerTestSchemas();

const contentDir = fileURLToPath(new URL('./__fixtures__/content', import.meta.url));

const loop = {
  key: 'loop',
  trace: traceLoop,
  panelKinds: { nums: 'test-array', total: 'test-map' },
  effectKinds: ['fly'],
  counterLabel: 'numbers added',
};
const pairs = {
  key: 'pairs',
  trace: tracePairs,
  panelKinds: { nums: 'test-array' },
  effectKinds: ['move'],
  counterLabel: 'reads',
};

const options = (o: Partial<ProblemCheckOptions> = {}): ProblemCheckOptions => ({
  slug: 'sum-all',
  contentDir,
  approaches: [loop, pairs],
  explainer: explain,
  reference,
  inputs,
  randomCount: 50,
  ...o,
});

const codes = (o: Partial<ProblemCheckOptions>) =>
  [...new Set(runProblemChecks(options(o)).violations.map((v) => v.code))].sort();

describe('runProblemChecks', () => {
  it('passes a correct problem and counts its work', () => {
    const report = assertProblemChecks(options({ randomCount: 200 }));
    expect(report.violations).toEqual([]);
    expect(report.stats).toMatchObject({ examples: 3, randomInputs: 200 });
    // 3 examples × 2 approaches + 1 no-names rerun × 2 + 200 × 2 random traces.
    expect(report.stats.traces).toBe(3 * 2 + 2 + 200 * 2);
  });

  it('defaults to the repo content directory', () => {
    expect(DEFAULT_CONTENT_DIR.replace(/\\/g, '/')).toMatch(/\/content$/);
    expect(DEFAULT_CONTENT_DIR.replace(/\\/g, '/')).not.toMatch(/\/web\/content$/);
  });

  it('reports a missing problem folder', () => {
    expect(codes({ slug: 'no-such-problem' })).toEqual(['CT-5']);
  });

  it('EN-22 / EN-3: a tracer with a wrong result on some inputs', () => {
    const wrong: Tracer = (input, o) => {
      const f = traceLoop(input, o);
      const last = f[f.length - 1] as Frame;
      if ((input.nums as number[]).length === 4) last.result = 999;
      return f;
    };
    const report = runProblemChecks(options({ approaches: [{ ...loop, trace: wrong }, pairs] }));
    expect(report.violations.length).toBeGreaterThan(0);
    expect(new Set(report.violations.map((v) => v.code))).toEqual(new Set(['EN-3']));
    expect(report.violations[0]!.context).toMatch(/^random seed \d+ · loop · input /);
  });

  it('EN-22: a wrong reference is caught on the examples', () => {
    expect(codes({ reference: () => 0 })).toContain('EN-22');
  });

  it('EN-13: a step emitted only on random inputs that is not in the code', () => {
    const extra: Tracer = (input, o) => {
      const f = traceLoop(input, o);
      if ((input.nums as number[]).length === 6) f[1]!.step = 'peek';
      return f;
    };
    const v = runProblemChecks(options({ approaches: [{ ...loop, trace: extra }, pairs] })).violations;
    expect(v.filter((x) => x.code === 'EN-13').map((x) => x.message)).toEqual([
      'python: emitted step "peek" has no marker',
      'javascript: emitted step "peek" has no marker',
      'typescript: emitted step "peek" has no marker',
    ]);
  });

  it('EN-14: a step in code never emitted on an example', () => {
    const noAdd: Tracer = (input, o) => traceLoop(input, o).map((f) => (f.step === 'add' ? { ...f, step: 'loop' } : f));
    const v = runProblemChecks(options({ approaches: [{ ...loop, trace: noAdd }, pairs] })).violations;
    expect(v.filter((x) => x.code === 'EN-14')).toHaveLength(3);
  });

  it('EN-15: a variable name not in the code', () => {
    const renamed: Tracer = (input, o) =>
      traceLoop(input, o).map((f) => ({
        ...f,
        vars: f.vars.map(([n, val]) => [n === 'num' ? 'value' : n, val] as [string, typeof val]),
      }));
    expect(codes({ approaches: [{ ...loop, trace: renamed }, pairs] })).toEqual(['EN-15']);
  });

  it('EN-26: a re-skinned second approach, and undeclared or unplayed effects', () => {
    expect(
      codes({
        approaches: [loop, { ...pairs, key: 'pairs', panelKinds: { nums: 'test-array' }, effectKinds: ['fly'] }],
      }),
    ).toContain('EN-26');
    // Different panels but the same motions and the same counter: two of three shared → a re-skin.
    const reskin = runProblemChecks(
      options({ approaches: [loop, { ...pairs, effectKinds: ['fly'], counterLabel: 'numbers added' }] }),
    ).violations;
    expect(reskin.some((v) => v.code === 'VS-41')).toBe(true);
    expect(codes({ approaches: [{ ...loop, effectKinds: [] }, pairs] })).toContain('EN-26');
  });

  it('FR-23: the non-default approach must end on comparison bars', () => {
    const noBars: Tracer = (input, o) =>
      tracePairs(input, o).map((f) => {
        const { compare: _c, ...rest } = f;
        return rest;
      });
    expect(codes({ approaches: [loop, { ...pairs, trace: noBars }] })).toEqual(['FR-23']);
  });

  it('FR-46: approaches in meta.json must match the tested ones', () => {
    expect(codes({ approaches: [loop] })).toContain('FR-46');
  });

  it('EN-21: randomValid producing an invalid input', () => {
    expect(codes({ inputs: { ...inputs, randomValid: () => ({ nums: [] }) } })).toContain('EN-21');
  });

  it('EN-6: a throwing or non-deterministic tracer', () => {
    expect(
      codes({
        approaches: [
          loop,
          {
            ...pairs,
            trace: () => {
              throw new Error('boom');
            },
          },
        ],
      }),
    ).toContain('EN-6');
    let n = 0;
    const flaky: Tracer = (input, o) => {
      const f = traceLoop(input, o);
      f[0]!.narration = `Start ${n++}.`;
      return f;
    };
    expect(codes({ approaches: [{ ...loop, trace: flaky }, pairs] })).toContain('EN-6');
  });

  it('EN-8: a broken explainer', () => {
    expect(codes({ explainer: (ex) => explain(ex).slice(0, 5) })).toContain('EN-8');
  });

  it('EN-9: lead panel declared by every approach unless exempt', () => {
    expect(codes({ leadPanel: 'nums' })).toEqual([]);
    const v = runProblemChecks(options({ leadPanel: 'total' })).violations;
    expect(v.filter((x) => x.code === 'EN-9').map((x) => x.context)).toEqual(
      expect.arrayContaining(['pairs · lead panel']),
    );
    expect(
      runProblemChecks(options({ leadPanel: 'total', leadPanelExempt: ['pairs'] })).violations.some(
        (x) => x.context === 'pairs · lead panel',
      ),
    ).toBe(false);
  });

  it('orderInsensitive compares answers as sets', () => {
    const rev: Tracer = (input, o) => traceLoop(input, o);
    expect(codes({ orderInsensitive: true, approaches: [{ ...loop, trace: rev }, pairs] })).toEqual([]);
  });

  it('assertProblemChecks throws with a readable list', () => {
    expect(() => assertProblemChecks(options({ reference: () => 0 }))).toThrow(
      /sum-all: \d+ violation\(s\)\n- \[EN-22\]/,
    );
    expect(formatViolations([{ code: 'EN-1', message: 'x', frame: 2, context: 'c' }])).toBe('- [EN-1] c · frame 2: x');
    expect(
      formatViolations(
        Array.from({ length: 3 }, () => ({ code: 'X', message: 'm' })),
        1,
      ),
    ).toMatch(/and 2 more/);
  });
});
