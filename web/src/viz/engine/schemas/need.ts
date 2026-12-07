/**
 * Need row panel state (P01 hash map, §9: "need row (equation "need = 13 − 5 =" with a probe chip)").
 * One addressable element: the probe chip, id `NEED_PROBE_ID`, where a lookup `fly` starts.
 */
import { z } from 'zod';
import { cellValueSchema, panelKind } from './base';
import { registerPanelSchema } from './registry';

/** Element id of the probe chip. */
export const NEED_PROBE_ID = 'probe';

export const needStateSchema = z.object({
  kind: panelKind('need'),
  /** Small uppercase label before the equation, e.g. "partner needed". */
  label: z.string().min(1).optional(),
  /** e.g. "need = 13 − 5 =" (or "need = target − num" before the first number). */
  equation: z.string().min(1),
  /** Probe chip value; null shows "?" in the dashed (inactive) chip. */
  chip: cellValueSchema.nullable(),
});

export type NeedState = z.infer<typeof needStateSchema>;

registerPanelSchema('need', needStateSchema, {
  explainer: false,
  elementIds: () => [NEED_PROBE_ID],
});
