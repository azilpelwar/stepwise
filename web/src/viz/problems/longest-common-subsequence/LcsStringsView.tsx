/**
 * `lcs-strings` view (P11): text1 above text2, each drawn by the shared StringView, with a line from every paired
 * character of text1 down to its partner in text2. Lines are measured from the rendered cells (so they follow
 * StringView's own sizing and scrolling) and re-measured on resize and on scroll (EC-5): on phones a long string
 * scrolls inside the panel and the lines, clipped to the panel, follow it. Each line is a vertical S-curve with the
 * same easing for every pair, so pairs in order never cross and pairs out of order always do (§9 P11 explainer).
 * found = success, compare = accent, rejected = danger dashed (+ an optional chip, e.g. "order must be kept").
 * Found lines also carry a non-colour cue: a heavier stroke and a dot at each end (like the §6.3 link), so they read
 * apart from compare lines without colour. The text2 label sits under its string, so no line crosses it.
 */
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { StringViewState } from '../../engine/schemas/string';
import { ELEMENT_ATTR } from '../../primitives/overlay/elements';
import { MOTION_CLASS, useMountValue, useVizMotion } from '../../primitives/motion';
import { StringView } from '../../primitives/StringView';
import { bottomId, topId, type LcsLink, type LcsRow, type LcsStringsState } from './schemas';
import '../../primitives/viz.css';
import './lcs.css';

export type LcsStringsViewProps = {
  state: LcsStringsState;
  panelId?: string;
  /** Stagger the characters in on this frame (explainer Input). */
  enter?: boolean;
};

const STROKE: Record<LcsLink['state'], string> = {
  found: 'var(--ds-success)',
  compare: 'var(--ds-accent)',
  rejected: 'var(--ds-danger)',
};

type Line = {
  key: string;
  d: string;
  state: LcsLink['state'];
  label?: string;
  mx: number;
  my: number;
  ends: [[number, number], [number, number]];
};

const FOUND_DOT_R = 2.5;

function asString(row: LcsRow, id: (k: number) => string): StringViewState {
  return {
    kind: 'string',
    cells: row.cells.map((c, k) => ({ value: c.value, state: c.state, id: id(k) })),
    pointers: row.pointers,
    ranges: [],
    arcs: [],
  };
}

function LinkPath({ line }: { line: Line }) {
  const motion = useVizMotion();
  const animate = useMountValue(motion.transitions);
  const dashed = line.state === 'rejected';
  const cls = animate ? (dashed ? 'viz-m-connect-fade' : MOTION_CLASS.connect) : undefined;
  const found = line.state === 'found';
  return (
    <g data-state={line.state}>
      <path
        d={line.d}
        pathLength={1}
        className={cls}
        data-state={line.state}
        style={{
          stroke: STROKE[line.state],
          strokeDasharray: dashed ? '0.04 0.03' : '1 1',
          strokeWidth: found ? 2.5 : undefined,
        }}
      />
      {found
        ? line.ends.map(([cx, cy], k) => (
            <circle
              key={k}
              className="lcs-line-dot"
              cx={cx.toFixed(1)}
              cy={cy.toFixed(1)}
              r={FOUND_DOT_R}
              style={{ fill: STROKE.found }}
            />
          ))
        : null}
    </g>
  );
}

export function LcsStringsView({ state, panelId, enter = false }: LcsStringsViewProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const links = state.links;
  const linksKey = JSON.stringify(links) + `|${state.top.cells.length}|${state.bottom.cells.length}`;

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = () => {
      const base = root.getBoundingClientRect();
      const slot = (id: string) => root.querySelector<HTMLElement>(`[${ELEMENT_ATTR}="${id}"]`)?.parentElement ?? null;
      const topBox = root.querySelector<HTMLElement>('[data-lcs-row="top"]')?.getBoundingClientRect();
      const next: Line[] = [];
      for (const l of links) {
        const a = slot(topId(l.from))?.getBoundingClientRect();
        const b = slot(bottomId(l.to))?.getBoundingClientRect();
        if (!a || !b) continue;
        const x1 = a.left + a.width / 2 - base.left;
        const y1 = Math.max(a.bottom, topBox?.bottom ?? a.bottom) - base.top + 2;
        const x2 = b.left + b.width / 2 - base.left;
        const y2 = b.top - base.top - 4;
        const ym = (y1 + y2) / 2;
        next.push({
          key: `${l.from}>${l.to}:${l.state}`,
          d: `M${x1.toFixed(1)} ${y1.toFixed(1)} C${x1.toFixed(1)} ${ym.toFixed(1)} ${x2.toFixed(1)} ${ym.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`,
          state: l.state,
          label: l.label,
          mx: (x1 + x2) / 2,
          my: ym,
          ends: [
            [x1, y1],
            [x2, y2],
          ],
        });
      }
      setLines((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    measure();
    if (typeof ResizeObserver !== 'function') return;
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    for (const el of root.querySelectorAll('.viz-str')) ro.observe(el);
    // Phones: each string may scroll inside its panel (VS-55); the lines follow the characters.
    const scrollers = [...root.querySelectorAll<HTMLElement>('.viz-scroll')];
    for (const el of scrollers) el.addEventListener('scroll', measure, { passive: true });
    return () => {
      ro.disconnect();
      for (const el of scrollers) el.removeEventListener('scroll', measure);
    };
    // linksKey stands for `links` and the string lengths.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linksKey]);

  const shown = lines.filter((l) => links.some((k) => `${k.from}>${k.to}:${k.state}` === l.key));

  return (
    <div className="lcs-strings" ref={rootRef} data-panel-kind="lcs-strings" data-links={links.length}>
      <div className="viz-label lcs-row-label">{state.top.label ?? 'text1'}</div>
      <div data-lcs-row="top">
        <StringView state={asString(state.top, topId)} panelId={panelId} enter={enter} />
      </div>
      <div className="lcs-gap" aria-hidden="true" />
      <div data-lcs-row="bottom">
        <StringView state={asString(state.bottom, bottomId)} panelId={panelId} enter={enter} />
      </div>
      {/* Below its string, so the pairing lines (which end at text2's top edge) never cross it. */}
      <div className="viz-label lcs-row-label" data-lcs-label="bottom">
        {state.bottom.label ?? 'text2'}
      </div>
      <svg className="lcs-lines" aria-hidden="true">
        {shown.map((l) => (
          <LinkPath key={l.key} line={l} />
        ))}
      </svg>
      {shown.map((l) =>
        l.label ? (
          <div
            key={`label-${l.key}`}
            className="viz-arcl lcs-line-label"
            data-state={l.state}
            style={{ left: l.mx, top: l.my - 11 } as CSSProperties}
          >
            {l.label}
          </div>
        ) : null,
      )}
    </div>
  );
}
