/**
 * The visualization card of both stages (FR-12..FR-16, FR-21, FR-42, VS-50, NFR-2): a card header ("See the
 * problem" / "Watch the solution" + example label), the scenario strip, the module's layout mapped onto `VizStage`
 * (badge, goal line, output/result card, counter, comparison bars), the narration band and the player bar.
 */
import { forwardRef, useLayoutEffect, useRef, type ReactNode } from 'react';
import type { Animate } from '@/viz/engine/player';
import type { CompareBars, Effect, Json, PanelState } from '@/viz/engine/types';
import {
  Code,
  ComparisonBars,
  Counter,
  GoalLine,
  NarrationBand,
  ResultCard,
  ScenarioStrip,
  TargetBadge,
  VizStage,
  type PanelSlot,
  type VizRow,
} from '@/viz/primitives';
import type { LayoutSlot, ProblemLayout, TitlePart } from '@/viz/problems/types';
import type { Scenario } from '@/api/types';

export type VizPieces = {
  /** Badge per slot: Stage 1 from the explainer frame, Stage 2 from the input. null hides it (keeps its place). */
  badge?: { value: Json; emphasized?: boolean; visible: boolean } | null;
  goal?: string | null;
  result?: { value: Json; label: string; details: string[] } | null;
  counter?: { label: string; value: number } | null;
  compare?: (CompareBars & { title?: string }) | null;
  /** Extra panel-view options for the lead slot (explainer `enter`). */
  leadOptions?: Record<string, unknown>;
};

export type VizCardProps = {
  heading: string;
  headingId: string;
  sub: string;
  layout: ProblemLayout;
  panels: Record<string, PanelState>;
  narration: string;
  keyMoment?: string | null;
  label: string;
  animate: Animate;
  effects?: readonly Effect[];
  frameKey: string;
  scenario: Scenario | null;
  compactScenario?: boolean;
  pieces: VizPieces;
  /** Highlighted by the IO rows (FR-9): a panel id or the badge's input name. */
  ioFocus?: string | null;
  player: ReactNode;
};

function title(parts: readonly TitlePart[] | undefined): ReactNode {
  if (!parts) return undefined;
  return parts.map((p, i) => (typeof p === 'string' ? <span key={i}>{p}</span> : <Code key={i}>{p.code}</Code>));
}

function toSlot(slot: LayoutSlot, pieces: VizPieces, lead: boolean, ioFocus: string | null | undefined): PanelSlot {
  const content: ReactNode[] = [];
  for (const piece of slot.below ?? []) {
    if (piece === 'goal' && pieces.goal !== undefined) content.push(<GoalLine key="goal" text={pieces.goal} />);
    if (piece === 'result' && pieces.result)
      content.push(
        <ResultCard
          key="result"
          value={pieces.result.value}
          label={pieces.result.label}
          details={pieces.result.details}
        />,
      );
    if (piece === 'counter' && pieces.counter) {
      content.push(
        <Counter key="counter" title="operations" label={pieces.counter.label} value={pieces.counter.value} />,
      );
      if (pieces.compare) {
        const c = pieces.compare;
        content.push(
          <ComparisonBars
            key="bars"
            title={c.title}
            mine={{ approach: '', value: c.mine, unit: '', label: c.mineLabel }}
            optimal={{ approach: '', value: c.optimal, unit: '', label: c.optimalLabel }}
          />,
        );
      }
    }
  }
  let aside: ReactNode = undefined;
  if (slot.badge) {
    const b = pieces.badge;
    aside = (
      <TargetBadge
        label={slot.badge.label}
        value={b?.value ?? null}
        visible={b?.visible ?? false}
        emphasized={(b?.emphasized ?? false) || ioFocus === slot.badge.input}
      />
    );
  }
  return {
    panel: slot.panel,
    title: title(slot.title),
    aside,
    content: content.length ? <>{content}</> : undefined,
    options: { ...(slot.options ?? {}), ...(lead ? pieces.leadOptions : {}) },
  };
}

function toVizRows(layout: ProblemLayout, pieces: VizPieces, ioFocus?: string | null): VizRow[] {
  return layout.map((row, k) =>
    'columns' in row
      ? { columns: row.columns.map((s) => toSlot(s, pieces, false, ioFocus)), template: row.template }
      : toSlot(row, pieces, k === 0, ioFocus),
  );
}

/** FR-9: which explainer element an IO row points at: the panel with that id, the badge showing it, or the output. */
function ioMode(layout: ProblemLayout, focus: string | null | undefined): 'panel' | 'badge' | 'output' | null {
  if (!focus) return null;
  if (focus === 'output') return 'output';
  const slots = layout.flatMap((r) => ('columns' in r ? r.columns : [r]));
  if (slots.some((s) => s.panel === focus)) return 'panel';
  if (slots.some((s) => s.badge?.input === focus)) return 'badge';
  return null;
}

export const VizCard = forwardRef<HTMLElement, VizCardProps>(function VizCard(p, ref) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const mode = ioMode(p.layout, p.ioFocus);
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    for (const el of wrap.querySelectorAll('.sw-io-hl')) el.classList.remove('sw-io-hl');
    if (mode === 'panel') {
      for (const el of wrap.querySelectorAll<HTMLElement>('[data-slot]'))
        if (el.dataset.slot === p.ioFocus) el.classList.add('sw-io-hl');
    }
  });
  return (
    <section ref={ref} className="sw-card sw-flush sw-viz" aria-labelledby={p.headingId} data-testid="viz-card">
      <div className="sw-ch sw-ch-between">
        <h2 id={p.headingId}>{p.heading}</h2>
        <span className="sw-sub">{p.sub}</span>
      </div>
      <div ref={wrapRef} data-io={mode ?? undefined} className="sw-stage-wrap">
        <VizStage
          panels={p.panels}
          layout={toVizRows(p.layout, p.pieces, p.ioFocus)}
          label={p.label}
          animate={p.animate}
          effects={p.effects}
          frameKey={p.frameKey}
          before={
            p.scenario ? (
              <ScenarioStrip
                icon={p.scenario.icon}
                title={p.scenario.title}
                story={p.scenario.story}
                mapping={p.scenario.mapping}
                compact={p.compactScenario}
              />
            ) : undefined
          }
        />
      </div>
      <NarrationBand text={p.narration} keyMoment={p.keyMoment ?? null} />
      {p.player}
    </section>
  );
});
