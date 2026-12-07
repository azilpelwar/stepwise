/**
 * TimelineView panel state (VS-21): a number line with interval bars on lanes (one lane per input interval, so a
 * re-sort `move`s bars between lanes), an output lane of merged bars, an optional vertical sweep line and optional
 * event markers (+1 at a start, −1 at an end). Element ids: bar ids, output bar ids, event ids, and `TIMELINE_SWEEP_ID`
 * while a sweep line is shown.
 */
import { z } from 'zod';
import { panelKind, scenarioNameSchema, visualStateSchema } from './base';
import { registerPanelSchema } from './registry';

/** Element id of the sweep line. */
export const TIMELINE_SWEEP_ID = '~sweep';

export const timelineBarSchema = z.object({
  /** Stable id, e.g. the interval's index in the input, so a bar keeps its element when it changes lane. */
  id: z.string().min(1),
  start: z.number().int(),
  end: z.number().int(),
  state: visualStateSchema,
  /** Row of the bar, 0 = top. Lanes are unique, so sorting is a `move` between lanes. */
  lane: z.number().int().min(0),
  name: scenarioNameSchema.optional(),
});

export const timelineOutputSchema = z.object({
  id: z.string().min(1),
  start: z.number().int(),
  end: z.number().int(),
  state: visualStateSchema,
});

export const timelineEventSchema = z.object({
  id: z.string().min(1),
  at: z.number().int(),
  delta: z.union([z.literal(1), z.literal(-1)]),
  state: visualStateSchema,
  /** Position after sorting (1-based); shown under the marker. Absent before the sort. */
  order: z.number().int().min(1).optional(),
});

export const timelineStateSchema = z
  .object({
    kind: panelKind('timeline'),
    /** Visible range of the number line. */
    axis: z.object({ min: z.number().int(), max: z.number().int() }),
    bars: z.array(timelineBarSchema),
    /** The output lane (merged intervals), left to right. */
    output: z.array(timelineOutputSchema),
    /** Title of the output lane; default "merged". */
    outputLabel: z.string().min(1).max(24).optional(),
    sweep: z
      .object({ at: z.number().int(), label: z.string().min(1).max(24).optional() })
      .nullable()
      .optional(),
    events: z.array(timelineEventSchema).optional(),
  })
  .superRefine((s, ctx) => {
    const { min, max } = s.axis;
    if (!(min < max)) ctx.addIssue({ code: 'custom', path: ['axis'], message: 'axis.min must be below axis.max' });
    const inAxis = (v: number) => v >= min && v <= max;
    const ids = new Set<string>();
    const useId = (id: string, path: PropertyKey[]) => {
      if (id === TIMELINE_SWEEP_ID)
        ctx.addIssue({ code: 'custom', path, message: `"${TIMELINE_SWEEP_ID}" is reserved` });
      else if (ids.has(id)) ctx.addIssue({ code: 'custom', path, message: `duplicate element id "${id}"` });
      ids.add(id);
    };
    const lanes = new Set<number>();
    s.bars.forEach((b, i) => {
      useId(b.id, ['bars', i, 'id']);
      if (b.start > b.end)
        ctx.addIssue({ code: 'custom', path: ['bars', i, 'start'], message: `bars[${i}] starts after it ends` });
      if (!inAxis(b.start) || !inAxis(b.end))
        ctx.addIssue({ code: 'custom', path: ['bars', i], message: `bars[${i}] is outside the axis [${min}, ${max}]` });
      if (b.lane >= s.bars.length)
        ctx.addIssue({
          code: 'custom',
          path: ['bars', i, 'lane'],
          message: `bars[${i}].lane ${b.lane} is outside [0, ${s.bars.length - 1}]`,
        });
      if (lanes.has(b.lane))
        ctx.addIssue({ code: 'custom', path: ['bars', i, 'lane'], message: `lane ${b.lane} is used twice` });
      lanes.add(b.lane);
    });
    s.output.forEach((b, i) => {
      useId(b.id, ['output', i, 'id']);
      if (b.start > b.end)
        ctx.addIssue({ code: 'custom', path: ['output', i, 'start'], message: `output[${i}] starts after it ends` });
      if (!inAxis(b.start) || !inAxis(b.end))
        ctx.addIssue({
          code: 'custom',
          path: ['output', i],
          message: `output[${i}] is outside the axis [${min}, ${max}]`,
        });
    });
    (s.events ?? []).forEach((e, i) => {
      useId(e.id, ['events', i, 'id']);
      if (!inAxis(e.at))
        ctx.addIssue({
          code: 'custom',
          path: ['events', i, 'at'],
          message: `events[${i}].at ${e.at} is outside the axis [${min}, ${max}]`,
        });
    });
    if (s.sweep && !inAxis(s.sweep.at))
      ctx.addIssue({
        code: 'custom',
        path: ['sweep', 'at'],
        message: `sweep ${s.sweep.at} is outside the axis [${min}, ${max}]`,
      });
  });

export type TimelineViewState = z.infer<typeof timelineStateSchema>;
export type TimelineBar = TimelineViewState['bars'][number];
export type TimelineOutputBar = TimelineViewState['output'][number];
export type TimelineEvent = NonNullable<TimelineViewState['events']>[number];

/** Element ids an effect may address. */
export function timelineElementIds(s: TimelineViewState): string[] {
  const ids = [
    ...(s.bars ?? []).map((b) => b.id),
    ...(s.output ?? []).map((b) => b.id),
    ...(s.events ?? []).map((e) => e.id),
  ];
  if (s.sweep) ids.push(TIMELINE_SWEEP_ID);
  return ids;
}

registerPanelSchema('timeline', timelineStateSchema, {
  explainer: true,
  elementIds: (s) => timelineElementIds(s as TimelineViewState),
});
