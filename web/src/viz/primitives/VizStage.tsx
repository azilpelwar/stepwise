/**
 * VizStage (VS-50, NFR-2): the visualization area inside the viz card. Lays out panels by id with small uppercase
 * titles (code-like names keep their case via `<Code>`), side-by-side rows separated by hairlines, and the effect
 * overlay on top. Exposes `role="img"` with an `aria-label` (narration plus key state, see `describeFrame`).
 * It also sets the motion for the frame: `--viz-k` (speed factor) and no transitions on jumps or reduced motion.
 */
import { createElement, type CSSProperties, type ReactNode } from 'react';
import type { Animate } from '../engine/player';
import type { Effect, PanelState } from '../engine/types';
import { EffectOverlay } from './overlay/EffectOverlay';
import { VizMotionContext, resolveMotion, useCompact, useVizSettings } from './motion';
import { panelView } from './panelViews';
import './viz.css';

export type PanelSlot = {
  /** Panel id in `Frame.panels` (rendered with its kind's view). Omit for a content-only slot. */
  panel?: string;
  /** Small uppercase title (VS-50); wrap code-like names in `<Code>` so they keep their case. */
  title?: ReactNode;
  /** Right side of the title row, e.g. the explainer's `TargetBadge`. */
  aside?: ReactNode;
  /** Rendered under the panel (goal line, output card, "k of n" text) or alone (counter, need row). */
  content?: ReactNode;
  /** Extra props for the panel view (ArrayView `tall`, `enter`; HashMapView `showNames`). */
  options?: Record<string, unknown>;
};

/** One full-width slot, or a row of slots side by side with hairlines (prototype `.sides`, 3fr / 2fr). */
export type VizRow = PanelSlot | { columns: PanelSlot[]; template?: string };

export type VizStageProps = {
  panels: Record<string, PanelState>;
  layout: readonly VizRow[];
  /** `aria-label` of the `role="img"` stage (NFR-2). */
  label: string;
  /** How this frame was entered (player `Transition.animate`). */
  animate: Animate;
  effects?: readonly Effect[];
  /** Changes with every frame (and example/approach), so the overlay can cancel and replay effects. */
  frameKey: string | number;
  /** Rendered first, e.g. the scenario strip. */
  before?: ReactNode;
};

/** A code-like name inside a panel title: keeps its case (VS-50). */
export function Code({ children }: { children: ReactNode }) {
  return <span className="viz-code">{children}</span>;
}

function isColumns(row: VizRow): row is { columns: PanelSlot[]; template?: string } {
  return 'columns' in row;
}

function Slot({ slot, panels, lead }: { slot: PanelSlot; panels: Record<string, PanelState>; lead: boolean }) {
  const state = slot.panel ? panels[slot.panel] : undefined;
  const View = state ? panelView(state.kind) : undefined;
  const title = slot.title ?? null;
  const head =
    slot.aside !== undefined ? (
      <div className="viz-phead">
        <div className="viz-label">{title}</div>
        {slot.aside}
      </div>
    ) : title !== null ? (
      <div className="viz-label">{title}</div>
    ) : null;
  let body: ReactNode = null;
  if (slot.panel && state && View) body = createElement(View, { ...slot.options, state, panelId: slot.panel });
  else if (slot.panel && state) body = <div className="viz-empty">Unsupported panel “{state.kind}”</div>;
  return (
    <div className={lead ? 'viz-lead' : 'viz-panel'} data-slot={slot.panel ?? 'content'}>
      {head}
      {body}
      {slot.content}
    </div>
  );
}

export function VizStage({ panels, layout, label, animate, effects, frameKey, before }: VizStageProps) {
  const settings = useVizSettings();
  const compact = useCompact();
  const motion = resolveMotion(settings, animate);
  const style = { '--viz-k': String(motion.factor) } as CSSProperties;
  const classes = ['viz-stage', compact ? 'viz-compact' : '', motion.transitions ? '' : 'viz-noanim']
    .filter(Boolean)
    .join(' ');
  return (
    <VizMotionContext.Provider value={motion}>
      <div className={classes} style={style} role="img" aria-label={label} data-animate={animate}>
        {before}
        {layout.map((row, k) => {
          if (isColumns(row)) {
            const last = k === layout.length - 1;
            return (
              <div
                key={k}
                className={`viz-sides${last ? ' viz-last' : ''}`}
                // A CSS variable, not grid-template-columns, so the compact (< 640px) rule can still stack the columns.
                style={row.template ? ({ '--viz-cols': row.template } as CSSProperties) : undefined}
              >
                {row.columns.map((slot, c) => (
                  <div key={c}>
                    <Slot slot={slot} panels={panels} lead={false} />
                  </div>
                ))}
              </div>
            );
          }
          return <Slot key={k} slot={row} panels={panels} lead={k === 0 && !!row.panel} />;
        })}
        <EffectOverlay effects={effects} frameKey={frameKey} />
      </div>
    </VizMotionContext.Provider>
  );
}
