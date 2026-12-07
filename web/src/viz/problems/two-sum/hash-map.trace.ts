/**
 * Two Sum · hash map (default). Signature "remember, then look up in one jump" (§9 P01, VS-42): panels `nums`,
 * `need` (equation + probe chip) and `seen`. On `lookup` the probe `fly`s from the need row to the matching row or
 * to a dashed "8 → not found" row; on `insert` "5→3" `fly`s from the cell into a new row; on the hit the row turns
 * `found` and a `link` draws from the row to the partner cell. Reproduces the prototype's `traceHash()`.
 */
import type { HashMapViewState } from '../../engine/schemas/hashmap';
import { MISS_ID } from '../../engine/schemas/hashmap';
import { NEED_PROBE_ID, type NeedState } from '../../engine/schemas/need';
import type { Effect, Frame, Json, Tracer, VisualState } from '../../engine/types';
import { asTwoSum, numsNames, numsPanel, par, plural, tagName } from './model';

export const HASH_MAP_COUNTER = 'lookups in seen';

export const traceHashMap: Tracer = (input, options) => {
  const { nums, target } = asTwoSum(input);
  const names = numsNames(options?.names, nums);
  const n = nums.length;
  const frames: Frame[] = [];
  const seen = new Map<number, number>();
  const order: number[] = [];
  let lookups = 0;

  const seenText = () => `{${[...seen].map(([k, v]) => `${k}: ${v}`).join(', ')}}`;
  const vars = (i?: number, num?: number, need?: number): Frame['vars'] => [
    ['target', target],
    ['i', i ?? '—'],
    ['num', num ?? '—'],
    ['need', need ?? '—'],
    ['seen', seenText()],
  ];
  const seenPanel = (mark: { hit?: number; ins?: number; miss?: number } = {}): HashMapViewState => ({
    kind: 'hashmap',
    columns: ['value', 'index'],
    rows: order.map((key) => {
      const value = seen.get(key) as number;
      const state: VisualState = mark.hit === key ? 'found' : mark.ins === key ? 'new' : 'default';
      const name = names[value];
      return name ? { key, value, state, name } : { key, value, state };
    }),
    ...(mark.miss !== undefined ? { miss: mark.miss } : {}),
  });
  const needPanel = (num?: number, need?: number): NeedState =>
    num === undefined
      ? { kind: 'need', equation: 'need = target − num', chip: null }
      : { kind: 'need', label: 'partner needed', equation: `need = ${target} − ${par(num)} =`, chip: need ?? null };
  const push = (f: Omit<Frame, 'counter'>) =>
    frames.push({ ...f, counter: { label: HASH_MAP_COUNTER, value: lookups } });

  push({
    step: 'init',
    narration: 'Start with an empty map called seen. It will remember each value and the index where it appeared.',
    panels: { nums: numsPanel(nums, () => 'default', names), need: needPanel(), seen: seenPanel() },
    vars: vars(),
  });

  for (let i = 0; i < n; i++) {
    const num = nums[i] as number;
    const st = (k: number): VisualState => (k < i ? 'done' : k === i ? 'active' : 'default');
    const pointers = [{ name: 'i', index: i, primary: true }];
    const numsAt = (state: (k: number) => VisualState) => numsPanel(nums, state, names, { pointers });

    push({
      step: 'loop',
      narration: `Look at nums[${i}] = ${num}${tagName(names[i])}.`,
      panels: { nums: numsAt(st), need: needPanel(num), seen: seenPanel() },
      vars: vars(i, num),
    });
    const need = target - num;
    push({
      step: 'compute-need',
      narration: `Its partner would have to be ${target} − ${par(num)} = ${need}.`,
      panels: { nums: numsAt(st), need: needPanel(num, need), seen: seenPanel() },
      vars: vars(i, num, need),
    });

    lookups++;
    const probe = { panel: 'need', id: NEED_PROBE_ID };
    const j = seen.get(need);
    if (j !== undefined) {
      const found = (k: number): VisualState => (k === i || k === j ? 'found' : st(k));
      const link: Effect = {
        kind: 'link',
        from: { panel: 'seen', id: String(need) },
        to: { panel: 'nums', id: String(j) },
        state: 'found',
      };
      const panels = { nums: numsAt(found), need: needPanel(num, need), seen: seenPanel({ hit: need }) };
      push({
        step: 'lookup',
        narration: `${need} is already in seen at index ${j}${tagName(names[j])}. No scanning: one lookup found it.`,
        panels,
        vars: vars(i, num, need),
        effects: [{ kind: 'fly', from: probe, to: { panel: 'seen', id: String(need) }, label: String(need) }, link],
        keyMoment: { label: 'Found the pair' },
      });
      const result: Json = [j, i];
      push({
        step: 'return',
        narration: `Return [${j}, ${i}]. One pass, ${plural(lookups, 'lookup', 'lookups')}.`,
        panels,
        vars: vars(i, num, need),
        // The link lives only on the "Found the pair" key moment: here the result card would sit on its path.
        effects: [],
        result,
      });
      return frames;
    }

    push({
      step: 'lookup',
      narration: `${need} is not in seen yet, so nothing earlier pairs with ${num}.`,
      panels: { nums: numsAt(st), need: needPanel(num, need), seen: seenPanel({ miss: need }) },
      vars: vars(i, num, need),
      effects: [{ kind: 'fly', from: probe, to: { panel: 'seen', id: MISS_ID }, label: String(need) }],
    });

    if (!seen.has(num)) order.push(num);
    seen.set(num, i);
    push({
      step: 'insert',
      narration: `Remember ${num} → ${i}${tagName(names[i])} in seen, so a later number can find it.`,
      panels: { nums: numsAt(st), need: needPanel(num, need), seen: seenPanel({ ins: num }) },
      vars: vars(i, num, need),
      effects: [
        {
          kind: 'fly',
          from: { panel: 'nums', id: String(i) },
          to: { panel: 'seen', id: String(num) },
          label: `${num}→${i}`,
        },
      ],
    });
  }

  // Unreachable for valid input (exactly one pair); kept so any input ends on `return` (EC-7).
  push({
    step: 'return',
    narration: 'No pair found. Return an empty list.',
    panels: { nums: numsPanel(nums, () => 'done', names), need: needPanel(), seen: seenPanel() },
    vars: vars(),
    result: [],
  });
  return frames;
};
