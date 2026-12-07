/**
 * Building blocks for per-primitive panel schemas (SPEC §7.2). Primitive owners compose these in
 * `schemas/<kind>.ts` and call `registerPanelSchema` (see `registry.ts`).
 */
import { z } from 'zod';
import { VISUAL_STATES } from '../types';

export const visualStateSchema = z.enum(VISUAL_STATES);

export const cellValueSchema = z.union([z.string(), z.number()]);

/** Scenario names are ≤ 12 characters (CT-4). */
export const scenarioNameSchema = z.string().min(1).max(12);

/** One cell of an array/string-like panel. Extend it (`cellSchema.extend({...})`) for extra fields. */
export const cellSchema = z.object({
  value: cellValueSchema,
  state: visualStateSchema,
  name: scenarioNameSchema.optional(),
});

/** A pointer tag (VS-3). Its bound is checked against the panel by `refinePointerBounds` (EN-11). */
export const pointerSchema = z.object({
  name: z.string().min(1),
  index: z.number().int(),
  primary: z.boolean().optional(),
});

export const rangeSchema = z.object({
  from: z.number().int(),
  to: z.number().int(),
  label: z.string().optional(),
  state: z.enum(['range', 'ghost', 'found']),
});

export const arcSchema = z.object({
  from: z.number().int(),
  to: z.number().int(),
  label: z.string(),
  state: z.enum(['compare', 'found', 'rejected']),
});

/** `kind` literal for a panel schema: `z.object({ kind: panelKind('array'), ... })`. */
export function panelKind<K extends string>(kind: K) {
  return z.literal(kind);
}

/** EN-11: a pointer index is valid in `[-1, length]`; −1 and `length` mean "before start" / "past end". */
export function pointerInBounds(index: number, length: number): boolean {
  return Number.isInteger(index) && index >= -1 && index <= length;
}

/** Indices of the pointers that break EN-11. */
export function pointersOutOfBounds(pointers: ReadonlyArray<{ index: number }>, length: number): number[] {
  const bad: number[] = [];
  pointers.forEach((p, i) => {
    if (!pointerInBounds(p.index, length)) bad.push(i);
  });
  return bad;
}

type RefineCtx = { addIssue: (issue: { code: 'custom'; message: string; path: PropertyKey[] }) => void };

/**
 * A `superRefine` callback enforcing EN-11 on a panel: every pointer index in `[-1, length]`.
 * Usage: `z.object({...}).superRefine(refinePointerBounds((s) => s.cells.length))`.
 */
export function refinePointerBounds<T extends { pointers: ReadonlyArray<{ name: string; index: number }> }>(
  lengthOf: (state: T) => number,
  key = 'pointers',
) {
  return (state: T, ctx: RefineCtx): void => {
    const length = lengthOf(state);
    for (const i of pointersOutOfBounds(state.pointers, length)) {
      const p = state.pointers[i];
      ctx.addIssue({
        code: 'custom',
        path: [key, i, 'index'],
        message: `EN-11: pointer "${p?.name}" index ${p?.index} is outside [-1, ${length}]`,
      });
    }
  };
}

/**
 * A `superRefine` callback checking that `from`/`to` of ranges or arcs are element indices in `[0, length − 1]`.
 * With `ordered` (ranges and folds), `from > to` is rejected too; arcs leave it off because they may point either way.
 */
export function refineSpanBounds<T>(
  lengthOf: (state: T) => number,
  spansOf: (state: T) => ReadonlyArray<{ from: number; to: number }>,
  key: string,
  { ordered = false }: { ordered?: boolean } = {},
) {
  return (state: T, ctx: RefineCtx): void => {
    const length = lengthOf(state);
    spansOf(state).forEach((s, i) => {
      let inBounds = true;
      for (const end of ['from', 'to'] as const) {
        const v = s[end];
        if (!Number.isInteger(v) || v < 0 || v >= length) {
          inBounds = false;
          ctx.addIssue({
            code: 'custom',
            path: [key, i, end],
            message: `${key}[${i}].${end} ${v} is outside [0, ${length - 1}]`,
          });
        }
      }
      if (ordered && inBounds && s.from > s.to) {
        ctx.addIssue({
          code: 'custom',
          path: [key, i, 'from'],
          message: `${key}[${i}].from ${s.from} is after to ${s.to}`,
        });
      }
    });
  };
}
