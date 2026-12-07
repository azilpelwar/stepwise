/**
 * CallStackView panel state (VS-19): call frames `fn(args)` from the bottom (first call) to the top (current call).
 * The top frame is highlighted by the view; a frame shows its return value (`returns`) on the step before it pops.
 * Element ids: frame ids. Used by P06, P07, P08, P09 (recursive / DFS approaches).
 */
import { z } from 'zod';
import { panelKind, visualStateSchema } from './base';
import { registerPanelSchema } from './registry';

export const callFrameSchema = z.object({
  /** Stable id (e.g. call number), so a frame keeps its element across steps. */
  id: z.string().min(1),
  /** Function name as in code, e.g. "reverseList". */
  fn: z.string().min(1),
  /** Arguments as shown, e.g. "4" or "1, 2". */
  args: z.string(),
  state: visualStateSchema,
  /** Return value, shown as "→ value" on the step before the frame pops. */
  returns: z.string().optional(),
  /** Short note after the call, e.g. a scenario name. */
  note: z.string().max(24).optional(),
});

export const callStackStateSchema = z
  .object({
    kind: panelKind('calls'),
    /** Bottom (first call) → top (current call). */
    frames: z.array(callFrameSchema),
  })
  .superRefine((s, ctx) => {
    const ids = new Set<string>();
    s.frames.forEach((f, i) => {
      if (ids.has(f.id))
        ctx.addIssue({ code: 'custom', path: ['frames', i, 'id'], message: `duplicate frame id "${f.id}"` });
      ids.add(f.id);
    });
  });

export type CallStackViewState = z.infer<typeof callStackStateSchema>;
export type CallFrame = CallStackViewState['frames'][number];

registerPanelSchema('calls', callStackStateSchema, {
  explainer: false,
  elementIds: (s) => ((s as CallStackViewState).frames ?? []).map((f) => f.id),
});
