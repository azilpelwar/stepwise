// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { registerTestSchemas } from './__fixtures__/testSchemas';
import {
  checkExplainer,
  checkSignatures,
  checkStepKeys,
  checkTrace,
  checkVarNames,
  collectVarNames,
  deepEqual,
  isJson,
  observedEffectKinds,
  unorderedEqual,
  type CheckTraceOptions,
} from './checks';
import type { ExplainerFrame, Frame, PanelState } from './types';

registerTestSchemas();

const nums = (n = 3, pointers: Array<{ name: string; index: number }> = []): PanelState => ({
  kind: 'test-array',
  cells: Array.from({ length: n }, (_, i) => ({ value: i, state: 'default' })),
  pointers,
});
const map = (keys: string[] = []): PanelState => ({
  kind: 'test-map',
  rows: keys.map((key) => ({ key, value: 1, state: 'default' })),
});

function validTrace(): Frame[] {
  const counter = { label: 'lookups', value: 0 };
  return [
    { step: 'init', narration: 'Start.', panels: { nums: nums(), seen: map() }, vars: [['target', 3]], counter },
    {
      step: 'insert',
      narration: 'Remember 0.',
      panels: { nums: nums(3, [{ name: 'i', index: 0 }]), seen: map(['0']) },
      vars: [
        ['target', 3],
        ['i', 0],
      ],
      counter: { label: 'lookups', value: 1 },
      effects: [{ kind: 'fly', from: { panel: 'nums', id: '0' }, to: { panel: 'seen', id: '0' }, label: '0→0' }],
    },
    {
      step: 'lookup',
      narration: 'Found it.',
      panels: { nums: nums(3, [{ name: 'i', index: 2 }]), seen: map(['0']) },
      vars: [
        ['target', 3],
        ['i', 2],
      ],
      counter: { label: 'lookups', value: 2 },
      keyMoment: { label: 'Found the pair' },
      effects: [{ kind: 'link', from: { panel: 'seen', id: '0' }, to: { panel: 'nums', id: '0' }, state: 'found' }],
    },
    {
      step: 'return',
      narration: 'Return [0, 2].',
      panels: { nums: nums(), seen: map(['0']) },
      vars: [['target', 3]],
      counter: { label: 'lookups', value: 2 },
      result: [0, 2],
    },
  ];
}

const opts: CheckTraceOptions = {
  declaredPanels: { nums: 'test-array', seen: 'test-map' },
  expected: [0, 2],
  counterLabel: 'lookups',
};
const codes = (v: Array<{ code: string }>) => [...new Set(v.map((x) => x.code))];
function mutate(fn: (f: Frame[]) => void): Frame[] {
  const f = structuredClone(validTrace());
  fn(f);
  return f;
}

describe('checkTrace', () => {
  it('passes a valid trace', () => {
    expect(checkTrace(validTrace(), opts)).toEqual([]);
  });

  it('EN-1: empty trace', () => {
    expect(codes(checkTrace([], opts))).toEqual(['EN-1']);
  });

  it('EN-1: does not start with init', () => {
    expect(
      codes(
        checkTrace(
          mutate((f) => (f[0]!.step = 'loop')),
          opts,
        ),
      ),
    ).toEqual(['EN-1']);
  });

  it('EN-1: does not end with return', () => {
    expect(
      codes(
        checkTrace(
          mutate((f) => (f[3]!.step = 'done')),
          opts,
        ),
      ),
    ).toEqual(['EN-1']);
  });

  it('EN-1: final frame without result, and result on an earlier frame', () => {
    expect(
      codes(
        checkTrace(
          mutate((f) => delete f[3]!.result),
          opts,
        ),
      ),
    ).toEqual(['EN-1']);
    expect(
      codes(
        checkTrace(
          mutate((f) => (f[1]!.result = 1)),
          opts,
        ),
      ),
    ).toEqual(['EN-1']);
  });

  it('EN-1: return before the end, init after the start', () => {
    expect(
      codes(
        checkTrace(
          mutate((f) => (f[1]!.step = 'return')),
          opts,
        ),
      ),
    ).toEqual(['EN-1']);
    expect(
      codes(
        checkTrace(
          mutate((f) => (f[2]!.step = 'init')),
          opts,
        ),
      ),
    ).toEqual(['EN-1']);
  });

  it('EN-2: a declared panel missing, an undeclared panel, a wrong kind', () => {
    expect(
      codes(
        checkTrace(
          mutate((f) => delete f[3]!.panels.seen),
          opts,
        ),
      ),
    ).toEqual(['EN-2']);
    expect(
      codes(
        checkTrace(
          mutate((f) => (f[1]!.panels.extra = map())),
          opts,
        ),
      ),
    ).toEqual(['EN-2']);
    expect(
      codes(
        checkTrace(
          mutate((f) => (f[2]!.panels.seen = nums())),
          opts,
        ),
      ),
    ).toContain('EN-2');
  });

  it('EN-3: wrong result; comparator can make it order-insensitive', () => {
    const swapped = mutate((f) => (f[3]!.result = [2, 0]));
    expect(codes(checkTrace(swapped, opts))).toEqual(['EN-3']);
    expect(checkTrace(swapped, { ...opts, compareResult: unorderedEqual })).toEqual([]);
  });

  it('EN-4: no key moment', () => {
    expect(
      codes(
        checkTrace(
          mutate((f) => delete f[2]!.keyMoment),
          opts,
        ),
      ),
    ).toEqual(['EN-4']);
  });

  it('EN-5: more than 2,000 frames', () => {
    const f = validTrace();
    const filler = f[1]!;
    const long = [f[0]!, ...Array.from({ length: 2000 }, () => filler), f[2]!, f[3]!];
    expect(codes(checkTrace(long, opts))).toEqual(['EN-5']);
    expect(codes(checkTrace(validTrace(), { ...opts, maxFrames: 3 }))).toEqual(['EN-5']);
  });

  it('EN-7: effect refs to a missing panel or element', () => {
    const badPanel = mutate((f) => {
      f[1]!.effects = [{ kind: 'fly', from: { panel: 'nope', id: '0' }, to: { panel: 'seen', id: '0' }, label: 'x' }];
    });
    expect(codes(checkTrace(badPanel, opts))).toEqual(['EN-7']);
    const badElement = mutate((f) => {
      f[2]!.effects = [
        { kind: 'link', from: { panel: 'seen', id: '9' }, to: { panel: 'nums', id: '7' }, state: 'found' },
      ];
    });
    expect(checkTrace(badElement, opts).filter((v) => v.code === 'EN-7')).toHaveLength(2);
  });

  it('EN-7: fly to a new element in the target panel of that frame is valid', () => {
    // frame 1 inserts row "0" and flies into it: valid (the row exists in that frame).
    expect(checkTrace(validTrace(), opts)).toEqual([]);
  });

  it('EN-7: fold ends must exist; empty fly label is invalid', () => {
    const fold = mutate((f) => (f[2]!.effects = [{ kind: 'fold', panel: 'nums', from: '0', to: '5' }]));
    expect(codes(checkTrace(fold, opts))).toEqual(['EN-7']);
    const okFold = mutate((f) => (f[2]!.effects = [{ kind: 'fold', panel: 'nums', from: '0', to: '1' }]));
    expect(checkTrace(okFold, opts)).toEqual([]);
    const label = mutate((f) => {
      f[1]!.effects = [{ kind: 'fly', from: { panel: 'nums', id: '0' }, to: { panel: 'seen', id: '0' }, label: '' }];
    });
    expect(codes(checkTrace(label, opts))).toEqual(['EN-7']);
  });

  it('EN-11: pointer out of bounds via the panel schema', () => {
    const f = mutate((f) => (f[1]!.panels.nums = nums(3, [{ name: 'i', index: 4 }])));
    expect(codes(checkTrace(f, opts))).toEqual(['EN-11']);
  });

  it('EN-11: pointer out of bounds is caught even when the panel schema does not check bounds', () => {
    const loose = (index: number): PanelState => ({ ...nums(3, [{ name: 'i', index }]), kind: 'test-array-no-bounds' });
    const looseOpts: CheckTraceOptions = {
      ...opts,
      declaredPanels: { nums: 'test-array-no-bounds', seen: 'test-map' },
    };
    const base = (index: number) =>
      mutate((f) => {
        for (const fr of f) fr.panels.nums = { ...fr.panels.nums!, kind: 'test-array-no-bounds' };
        f[1]!.panels.nums = loose(index);
      });
    const bad = checkTrace(base(4), looseOpts);
    expect(codes(bad)).toEqual(['EN-11']);
    expect(bad[0]!.message).toMatch(/pointer "i" index 4 is outside \[-1, 3\]/);
    expect(checkTrace(base(-2), looseOpts).map((v) => v.code)).toEqual(['EN-11']);
    // -1 and length are the "before start" / "past end" positions: valid.
    expect(checkTrace(base(3), looseOpts)).toEqual([]);
    expect(checkTrace(base(-1), looseOpts)).toEqual([]);
  });

  it('EN-11: a schema-checked bad pointer is reported once, not twice', () => {
    const f = mutate((f) => (f[1]!.panels.nums = nums(3, [{ name: 'i', index: 4 }])));
    expect(checkTrace(f, opts).filter((v) => v.code === 'EN-11')).toHaveLength(1);
  });

  it('EN-25: schema-invalid panel', () => {
    const f = mutate((f) => (f[0]!.panels.seen = { kind: 'test-map', rows: 'nope' }));
    expect(codes(checkTrace(f, opts))).toEqual(['EN-25']);
  });

  it('EN-25: narration over 140 chars or empty', () => {
    expect(
      codes(
        checkTrace(
          mutate((f) => (f[1]!.narration = 'x'.repeat(141))),
          opts,
        ),
      ),
    ).toEqual(['EN-25']);
    expect(
      checkTrace(
        mutate((f) => (f[1]!.narration = 'x'.repeat(140))),
        opts,
      ),
    ).toEqual([]);
    expect(
      codes(
        checkTrace(
          mutate((f) => (f[1]!.narration = '  ')),
          opts,
        ),
      ),
    ).toEqual(['EN-25']);
  });

  it('EN-25: key moment label over 30 chars', () => {
    expect(
      codes(
        checkTrace(
          mutate((f) => (f[2]!.keyMoment = { label: 'y'.repeat(31) })),
          opts,
        ),
      ),
    ).toEqual(['EN-25']);
    expect(
      checkTrace(
        mutate((f) => (f[2]!.keyMoment = { label: 'y'.repeat(30) })),
        opts,
      ),
    ).toEqual([]);
  });

  it('EN-25: counter label drift, negative counter, duplicate or non-JSON vars', () => {
    expect(
      codes(
        checkTrace(
          mutate((f) => (f[1]!.counter = { label: 'reads', value: 1 })),
          opts,
        ),
      ),
    ).toEqual(['EN-25']);
    expect(
      codes(
        checkTrace(
          mutate((f) => (f[1]!.counter = { label: 'lookups', value: -1 })),
          opts,
        ),
      ),
    ).toEqual(['EN-25']);
    expect(
      codes(
        checkTrace(
          mutate((f) => f[1]!.vars.push(['i', 1])),
          opts,
        ),
      ),
    ).toEqual(['EN-25']);
    expect(
      codes(
        checkTrace(
          mutate((f) => f[1]!.vars.push(['x', Number.NaN])),
          opts,
        ),
      ),
    ).toEqual(['EN-25']);
  });

  it('FR-23: requireCompare needs bars and a comparison label on the final frame', () => {
    expect(codes(checkTrace(validTrace(), { ...opts, requireCompare: true }))).toEqual(['FR-23']);
    const withBars = mutate((f) => {
      f[3]!.keyMoment = { label: 'Same answer, more work' };
      f[3]!.compare = {
        mine: 6,
        optimal: 2,
        mineLabel: 'Brute force · 6 checks',
        optimalLabel: 'Hash map · 2 lookups',
      };
    });
    expect(checkTrace(withBars, { ...opts, requireCompare: true })).toEqual([]);
    const memory = mutate((f) => {
      f[3]!.keyMoment = { label: 'Same answer, less memory' };
      f[3]!.compare = { mine: 2, optimal: 6, mineLabel: 'a', optimalLabel: 'b' };
    });
    expect(checkTrace(memory, { ...opts, requireCompare: true })).toEqual([]);
    const early = mutate((f) => (f[1]!.compare = { mine: 1, optimal: 1, mineLabel: 'a', optimalLabel: 'b' }));
    expect(codes(checkTrace(early, opts))).toEqual(['FR-23']);
  });
});

describe('result comparison helpers', () => {
  it('deepEqual ignores key order but not array order', () => {
    expect(deepEqual({ a: 1, b: [1, 2] }, { b: [1, 2], a: 1 })).toBe(true);
    expect(deepEqual([1, 2], [2, 1])).toBe(false);
    expect(deepEqual(null, 0)).toBe(false);
  });

  it('unorderedEqual ignores top-level array order only', () => {
    expect(unorderedEqual([4, 1], [1, 4])).toBe(true);
    expect(unorderedEqual([[1, 2]], [[2, 1]])).toBe(false);
    expect(unorderedEqual([1, 1, 2], [1, 2, 2])).toBe(false);
    expect(unorderedEqual(3, 3)).toBe(true);
  });

  it('isJson', () => {
    expect(isJson({ a: [1, 'x', null, true] })).toBe(true);
    expect(isJson(undefined)).toBe(false);
    expect(isJson(new Map())).toBe(false);
    expect(isJson(Infinity)).toBe(false);
  });
});

function validExplainer(): ExplainerFrame[] {
  const p = { nums: nums() };
  return [
    { chapter: 'input', narration: 'Numbers.', panels: p },
    { chapter: 'input', narration: 'Target.', panels: p, badge: { label: 'target', value: 3 } },
    { chapter: 'goal', narration: 'Find two that add to 3.', panels: p },
    { chapter: 'answer', narration: 'These two.', panels: p },
    { chapter: 'answer', narration: 'Buy the Pens and the Mug.', panels: p, output: [0, 2] },
    { chapter: 'watch-out', narration: 'Not the same item twice.', panels: p },
  ];
}
const exOpts = {
  expected: [0, 2],
  hasWatchOut: true,
  scenarioNarration: {
    goal: 'Find two that add to 3.',
    answer: 'Buy the Pens and the Mug.',
    watchOut: 'Not the same item twice.',
  },
};

describe('checkExplainer (EN-8, EN-24)', () => {
  it('passes a valid explainer', () => {
    expect(checkExplainer(validExplainer(), exOpts)).toEqual([]);
  });

  it('needs 6–20 frames', () => {
    expect(codes(checkExplainer(validExplainer().slice(1), { ...exOpts }))).toContain('EN-8');
    const long = [
      ...validExplainer().slice(0, 2),
      ...Array.from({ length: 17 }, () => validExplainer()[0]!),
      ...validExplainer().slice(2),
    ];
    expect(long.length).toBe(23);
    expect(checkExplainer(long, exOpts).some((v) => /frames/.test(v.message))).toBe(true);
    expect(codes(checkExplainer([], exOpts))).toEqual(['EN-8']);
  });

  it('chapters must be in order and input/goal/answer present', () => {
    const f = validExplainer();
    [f[2], f[3]] = [f[3]!, f[2]!];
    expect(checkExplainer(f, exOpts).some((v) => /out of order/.test(v.message))).toBe(true);
    const noGoal = validExplainer().map((x) => (x.chapter === 'goal' ? { ...x, chapter: 'input' as const } : x));
    expect(checkExplainer(noGoal, exOpts).some((v) => /"goal" is missing/.test(v.message))).toBe(true);
  });

  it('watch-out is required with a watchOut and forbidden without (EC-21)', () => {
    const noWatch = validExplainer().map((x) =>
      x.chapter === 'watch-out' ? { ...x, chapter: 'answer' as const, output: [0, 2] } : x,
    );
    expect(
      checkExplainer(noWatch, { ...exOpts, scenarioNarration: null }).some((v) =>
        /watch-out" is missing/.test(v.message),
      ),
    ).toBe(true);
    expect(codes(checkExplainer(validExplainer(), { ...exOpts, hasWatchOut: false }))).toEqual(['EC-21']);
  });

  it('final answer output must equal expected', () => {
    expect(codes(checkExplainer(validExplainer(), { ...exOpts, expected: [1, 2] }))).toEqual(['EN-8']);
    const f = validExplainer();
    delete f[4]!.output;
    expect(checkExplainer(f, exOpts).some((v) => /no output/.test(v.message))).toBe(true);
  });

  it('only input/output panel kinds (FR-15)', () => {
    const f = validExplainer();
    f[3] = { ...f[3]!, panels: { nums: nums(), seen: map() } };
    expect(codes(checkExplainer(f, exOpts))).toEqual(['FR-15']);
    expect(checkExplainer(f, { ...exOpts, allowedPanelKinds: ['test-array', 'test-map'] })).toEqual([]);
  });

  it('uses the scenario narration for goal, last answer and watch-out', () => {
    const v = checkExplainer(validExplainer(), {
      ...exOpts,
      scenarioNarration: { goal: 'Other goal.', answer: 'Other answer.', watchOut: 'Other.' },
    });
    expect(v).toHaveLength(3);
    expect(checkExplainer(validExplainer(), { ...exOpts, scenarioNarration: null })).toEqual([]);
  });

  it('narration ≤ 140 chars', () => {
    const f = validExplainer();
    f[0]!.narration = 'z'.repeat(141);
    expect(codes(checkExplainer(f, exOpts))).toEqual(['EN-25']);
  });
});

describe('checkStepKeys (EN-13, EN-14)', () => {
  const code = {
    python: ['init', 'loop', 'lookup', 'return'],
    javascript: ['init', 'loop', 'lookup', 'return'],
    typescript: ['init', 'loop', 'lookup', 'return'],
  };

  it('passes when keys match in all languages', () => {
    expect(checkStepKeys(['init', 'loop', 'lookup', 'return'], code)).toEqual([]);
  });

  it('EN-13: an emitted key missing in one language', () => {
    const v = checkStepKeys(['init', 'loop', 'lookup', 'return', 'insert'], {
      ...code,
      python: [...code.python, 'insert'],
    });
    expect(v.map((x) => x.message)).toEqual([
      'javascript: emitted step "insert" has no marker',
      'typescript: emitted step "insert" has no marker',
    ]);
  });

  it('EN-13: a random-input-only key still has to exist in code', () => {
    const v = checkStepKeys(
      { all: ['init', 'loop', 'lookup', 'return', 'rare'], examples: ['init', 'loop', 'lookup', 'return'] },
      code,
    );
    expect(codes(v)).toEqual(['EN-13']);
  });

  it('EN-14: a key in code never emitted on an example', () => {
    const v = checkStepKeys({ all: ['init', 'loop', 'lookup', 'return'], examples: ['init', 'loop', 'return'] }, code);
    expect(v).toHaveLength(3);
    expect(codes(v)).toEqual(['EN-14']);
  });

  it('EN-14: init and return exist in every language', () => {
    const v = checkStepKeys(['loop', 'lookup'], { ...code, typescript: ['loop', 'lookup'] });
    expect(
      v.filter((x) => x.message.startsWith('typescript') && /"(init|return)" has no marker/.test(x.message)),
    ).toHaveLength(2);
  });

  it('a missing language is a violation', () => {
    expect(
      codes(checkStepKeys(['init', 'return'], { python: ['init', 'return'], javascript: ['init', 'return'] })),
    ).toEqual(['EN-13']);
  });
});

describe('checkVarNames (EN-15)', () => {
  const py = 'def f(nums, target):  #@ init\n    i = 0\n    seen = {}\n    return i  #@ return\n';
  const js =
    'var f = function(nums, target) {  //@ init\n  let i = 0;\n  const seen = new Map();\n  return i;  //@ return\n};\n';
  const ts =
    'function f(nums: number[], target: number): number {  //@ init\n  let i = 0;\n  const seen = new Map<number, number>();\n  return i;  //@ return\n}\n';

  it('passes when every name is in all three files', () => {
    expect(checkVarNames(validTrace(), { python: py, javascript: js, typescript: ts })).toEqual([]);
  });

  it('collects vars and pointer tags', () => {
    const { vars, pointers } = collectVarNames(validTrace());
    expect([...vars]).toEqual(['target', 'i']);
    expect([...pointers]).toEqual(['i']);
  });

  it('flags a name missing in one language, including pointer tags', () => {
    const f = mutate((f) => (f[1]!.panels.nums = nums(3, [{ name: 'j', index: 0 }])));
    const v = checkVarNames(f, { python: py, javascript: js, typescript: ts });
    expect(v).toHaveLength(3);
    expect(v[0]!.message).toMatch(/pointer "j"/);
    const jsOnly = checkVarNames(validTrace(), {
      python: py,
      javascript: js.replace(/target/g, 'goal'),
      typescript: ts,
    });
    expect(jsOnly.map((x) => x.message)).toEqual(['javascript: variable "target" — "target" not in code']);
  });

  it('ignores names that appear only in comments or strings', () => {
    const withTrace = (code: string) => code.replace(/\bi\b/g, 'k');
    const f = mutate((f) => f[1]!.vars.push(['ghost', 0]));
    const pyC = withTrace(py).replace('    k = 0', '    k = 0  # ghost i') + 'msg = "ghost"\n';
    const jsC = withTrace(js).replace('  let k = 0;', '  let k = 0; /* ghost */ const s = `i ghost`;') + '// i\n';
    const tsC = withTrace(ts).replace('  let k = 0;', "  let k = 0; // ghost i\n  const s = 'ghost';");
    const v = checkVarNames(f, { python: pyC, javascript: jsC, typescript: tsC }).map((x) => x.message);
    for (const lang of ['python', 'javascript', 'typescript']) {
      expect(v).toContain(`${lang}: variable "ghost" — "ghost" not in code`);
      expect(v).toContain(`${lang}: pointer "i" — "i" not in code`);
    }
  });

  it('checks each identifier of an expression name, as whole words, ignoring markers', () => {
    const f = mutate((f) => f[1]!.vars.push(['nums[i] + nums[j]', 3]));
    const v = checkVarNames(f, { python: py, javascript: js, typescript: ts });
    expect(v).toHaveLength(3);
    expect(v[0]!.message).toMatch(/"j" not in code/);
    // "init" exists only inside a marker: it must not count as code.
    const g = mutate((f) => f[1]!.vars.push(['init', 0]));
    expect(checkVarNames(g, { python: py, javascript: js, typescript: ts })).toHaveLength(3);
  });

  it('accepts a list of traces and flags a missing language', () => {
    expect(codes(checkVarNames([validTrace(), validTrace()], { python: py, javascript: js }))).toEqual(['EN-15']);
  });
});

describe('checkSignatures (EN-26, VS-41)', () => {
  const hash = {
    key: 'hash-map',
    panelKinds: { nums: 'array', seen: 'hashmap' },
    effectKinds: ['fly', 'link'],
    counterLabel: 'lookups in seen',
  };
  const brute = {
    key: 'brute-force',
    panelKinds: ['array', 'pairgrid'],
    effectKinds: ['connect', 'fill'],
    counterLabel: 'pair sums checked',
  };

  it('passes approaches that differ in all three', () => {
    expect(checkSignatures([hash, brute])).toEqual([]);
  });

  it('passes approaches that differ in exactly two', () => {
    expect(checkSignatures([hash, { ...brute, counterLabel: 'lookups in seen' }])).toEqual([]);
  });

  it('flags a re-skin: same panels and same motions, new counter only', () => {
    const reskin = {
      key: 'reskin',
      panelKinds: ['hashmap', 'array'],
      effectKinds: ['link', 'fly'],
      counterLabel: 'probes',
    };
    const v = checkSignatures([hash, reskin]);
    expect(codes(v)).toEqual(['VS-41']);
    expect(v[0]!.message).toMatch(/panel set and motions/);
  });

  it('checks every pair among three approaches', () => {
    const memo = {
      key: 'memo',
      panelKinds: ['array', 'pairgrid'],
      effectKinds: ['connect', 'fill'],
      counterLabel: 'calls',
    };
    expect(checkSignatures([hash, brute, memo])).toHaveLength(1);
  });

  it('observedEffectKinds lists played effects', () => {
    expect([...observedEffectKinds([validTrace()])].sort()).toEqual(['fly', 'link']);
  });
});
