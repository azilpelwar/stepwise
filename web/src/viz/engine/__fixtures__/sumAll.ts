/** A toy problem ("sum all numbers") used to exercise testing.ts end to end. */
import { mulberry32, randInt, intArray } from '../random';
import type { Explainer, ExplainerFrame, Frame, InputsModule, PanelState, Reference, Tracer, VisualState } from '../types';

type Input = { nums: number[] };

const arr = (nums: number[], state: (i: number) => VisualState, pointers: Array<{ name: string; index: number }> = [], names?: string[]): PanelState => ({
  kind: 'test-array',
  cells: nums.map((value, i) => ({ value, state: state(i), ...(names?.[i] ? { name: names[i] } : {}) })),
  pointers,
});

const total = (value: number | null, state: VisualState = 'default'): PanelState => ({
  kind: 'test-map',
  rows: value === null ? [] : [{ key: 'total', value, state }],
});

export const traceLoop: Tracer = (input, options) => {
  const nums = (input as Input).nums;
  const names = options?.names?.nums as string[] | undefined;
  const nm = (i: number) => (names?.[i] ? ` (${names[i]})` : '');
  const F: Frame[] = [];
  let sum = 0;
  let count = 0;
  F.push({ step: 'init', narration: 'Start with total = 0.', panels: { nums: arr(nums, () => 'default'), total: total(0) }, vars: [['total', 0]], counter: { label: 'numbers added', value: 0 } });
  for (let i = 0; i < nums.length; i++) {
    const num = nums[i] as number;
    const st = (k: number): VisualState => (k < i ? 'done' : k === i ? 'active' : 'default');
    F.push({ step: 'loop', narration: `Read nums[${i}] = ${num}${nm(i)}.`, panels: { nums: arr(nums, st, [{ name: 'i', index: i }], names), total: total(sum) }, vars: [['total', sum], ['i', i], ['num', num]], counter: { label: 'numbers added', value: count } });
    sum += num;
    count++;
    const last = i === nums.length - 1;
    F.push({
      step: 'add',
      narration: `Add ${num}: total is now ${sum}.`,
      panels: { nums: arr(nums, st, [{ name: 'i', index: i }], names), total: total(sum, 'new') },
      vars: [['total', sum], ['i', i], ['num', num]],
      counter: { label: 'numbers added', value: count },
      effects: [{ kind: 'fly', from: { panel: 'nums', id: String(i) }, to: { panel: 'total', id: 'total' }, label: String(num) }],
      ...(last ? { keyMoment: { label: 'All added' } } : {}),
    });
  }
  F.push({ step: 'return', narration: `Return ${sum}.`, panels: { nums: arr(nums, () => 'done', [], names), total: total(sum, 'found') }, vars: [['total', sum]], counter: { label: 'numbers added', value: count }, result: sum });
  return F;
};

export const tracePairs: Tracer = (input) => {
  const nums = (input as Input).nums;
  const F: Frame[] = [];
  let sum = 0;
  let reads = 0;
  F.push({ step: 'init', narration: 'Start with total = 0.', panels: { nums: arr(nums, () => 'default') }, vars: [['total', 0]], counter: { label: 'reads', value: 0 } });
  for (let i = 0; i < nums.length; i++) {
    sum += nums[i] as number;
    reads += 2;
    F.push({ step: 'read', narration: `Read nums[${i}] twice.`, panels: { nums: arr(nums, (k) => (k === i ? 'active' : 'default'), [{ name: 'i', index: i }]) }, vars: [['total', sum], ['i', i]], counter: { label: 'reads', value: reads } });
  }
  const optimal = nums.length;
  F.push({
    step: 'return',
    narration: `Return ${sum}.`,
    panels: { nums: arr(nums, () => 'done') },
    vars: [['total', sum]],
    counter: { label: 'reads', value: reads },
    keyMoment: { label: 'Same answer, more work' },
    compare: { mine: reads, optimal, mineLabel: `pairs · ${reads} reads`, optimalLabel: `loop · ${optimal} additions` },
    result: sum,
  });
  return F;
};

export const reference: Reference = (input) => (input as Input).nums.reduce((a, b) => a + b, 0);

export const explain: Explainer = ({ input, expected, scenario }) => {
  const nums = (input as Input).nums;
  const names = scenario?.names?.nums as string[] | undefined;
  const p = (s: VisualState) => ({ nums: arr(nums, () => s, [], names) });
  const frames: ExplainerFrame[] = [
    { chapter: 'input', narration: 'Here are the numbers.', panels: p('default') },
    { chapter: 'input', narration: `There are ${nums.length} of them.`, panels: p('default') },
    { chapter: 'goal', narration: scenario?.narration.goal ?? 'Add them all up.', panels: p('compare') },
    { chapter: 'goal', narration: 'Every number counts once.', panels: p('compare'), badge: { label: 'goal', value: 'sum' } },
    { chapter: 'answer', narration: 'All of them together.', panels: p('found') },
    { chapter: 'answer', narration: scenario?.narration.answer ?? `The sum is ${String(expected)}.`, panels: p('found'), output: expected },
  ];
  return frames;
};

export const inputs: InputsModule = {
  validate: (input) => {
    const nums = (input as Partial<Input>)?.nums;
    if (!Array.isArray(nums) || nums.length < 1 || nums.length > 6) return { ok: false, errors: { nums: 'Use 1 to 6 numbers' } };
    return { ok: true };
  },
  randomValid: (seed) => {
    const rng = mulberry32(seed);
    return { nums: intArray(rng, randInt(rng, 1, 6), -9, 9) };
  },
};
