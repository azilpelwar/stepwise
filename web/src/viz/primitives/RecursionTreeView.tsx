/**
 * RecursionTreeView (VS-20, VS-43, VS-53): the call tree of a recursion in a tidy layout. A call `enter`s and its
 * edge draws (`connect`); its return value appears beside it; a memo hit is a small "memo" stub; identical subtrees
 * share a faint letter on a dashed outline, so repeated work is visible; "N calls" counts the calls so far.
 * The tree scales down to fit its panel (down to 60%, then scrolls), so n = 8 (41 calls) fits a 1024px viewport.
 */
import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import type { RecursionTreeViewState, RTreeNode } from '../engine/schemas/rtree';
import { rtreeCalls } from '../engine/schemas/rtree';
import { elementProps } from './overlay/elements';
import { MOTION_CLASS, useMountValue, useVizMotion } from './motion';
import { StateCue } from './StateCue';
import { tidyLayout } from './rtreeLayout';
import './viz.css';
import './RecursionTreeView.css';

export type RecursionTreeViewProps = {
  state: RecursionTreeViewState;
  panelId?: string;
};

/** Geometry in px: slot width per layout unit, node diameter, level height. */
const GEO = { slot: 34, node: 28, level: 46, stubW: 28, stubH: 16, pad: 8, hullPad: 2.5 } as const;
const MIN_SCALE = 0.6;

type Placed = { node: RTreeNode; cx: number; cy: number; w: number; h: number };

function Node({ p, panelId }: { p: Placed; panelId?: string }) {
  const motion = useVizMotion();
  const entering = useMountValue(motion.effects);
  const { node } = p;
  const style: CSSProperties = { left: p.cx - p.w / 2, top: p.cy - p.h / 2, width: p.w, height: p.h };
  return (
    <div
      className={`viz-rt-node${entering ? ` ${MOTION_CLASS.enter}` : ''}`}
      data-state={node.state}
      data-memo={node.memo ? 'true' : undefined}
      style={style}
      {...elementProps(panelId, node.id)}
    >
      {node.memo ? <span className="viz-rt-memo">memo</span> : <span className="viz-rt-k">{node.label}</span>}
      {node.value !== undefined && node.value !== null ? (
        <span
          key={String(node.value)}
          className={`viz-rt-val${entering ? '' : ` ${MOTION_CLASS.emphasize}`}`}
          data-value="true"
        >
          {node.value}
        </span>
      ) : null}
      {node.memo ? null : <StateCue state={node.state} />}
    </div>
  );
}

function Edge({ d, hot }: { d: string; hot: boolean }) {
  const motion = useVizMotion();
  const animate = useMountValue(motion.effects);
  return (
    <path
      d={d}
      pathLength={1}
      className={animate ? MOTION_CLASS.connect : undefined}
      data-hot={hot ? 'true' : undefined}
    />
  );
}

/** Width available to the tree, for scaling it down to fit (VS-55). */
function useAvailableWidth(ref: RefObject<HTMLDivElement | null>): number | null {
  const [width, setWidth] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth || null));
    ro.observe(el);
    setWidth(el.clientWidth || null);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

export function RecursionTreeView({ state, panelId }: RecursionTreeViewProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const available = useAvailableWidth(boxRef);
  const calls = rtreeCalls(state);
  const caption = `${calls} ${calls === 1 ? 'call' : 'calls'}`;

  if (calls === 0) {
    return (
      <>
        <div className="viz-empty" style={{ width: 52 * 3 }} data-empty="true" data-panel-kind="rtree">
          empty
        </div>
        <div className="viz-muted" data-calls="true">
          {caption}
        </div>
      </>
    );
  }

  const layout = tidyLayout(state.nodes);
  const width = layout.width * GEO.slot;
  const height = layout.depth * GEO.level - (GEO.level - GEO.node) + GEO.pad * 2;
  const placed = new Map<string, Placed>();
  for (const node of state.nodes) {
    const at = layout.pos.get(node.id);
    if (!at) continue;
    const memo = node.memo === true;
    placed.set(node.id, {
      node,
      cx: at.x * GEO.slot + GEO.slot / 2,
      cy: GEO.pad + at.depth * GEO.level + GEO.node / 2,
      w: memo ? GEO.stubW : GEO.node,
      h: memo ? GEO.stubH : GEO.node,
    });
  }
  const visible = state.nodes.filter((n) => !n.hidden);
  const kids = new Map<string, string[]>();
  for (const n of visible) if (n.parent) kids.set(n.parent, [...(kids.get(n.parent) ?? []), n.id]);

  // Faint outlines of identical subtrees, following the subtree's contour level by level: the tidy layout keeps
  // neighbouring subtrees one slot apart on every level, so outlines never overlap.
  const hulls = visible
    .filter((n) => n.group)
    .map((n) => {
      const levels = new Map<number, { l: number; r: number; t: number; b: number }>();
      const stack = [n.id];
      while (stack.length) {
        const id = stack.pop() as string;
        const p = placed.get(id);
        if (p) {
          const d = Math.round((p.cy - GEO.pad - GEO.node / 2) / GEO.level);
          const lv = levels.get(d) ?? { l: Infinity, r: -Infinity, t: p.cy - GEO.node / 2, b: p.cy + GEO.node / 2 };
          lv.l = Math.min(lv.l, p.cx - p.w / 2);
          lv.r = Math.max(lv.r, p.cx + p.w / 2);
          levels.set(d, lv);
        }
        stack.push(...(kids.get(id) ?? []));
      }
      const pad = GEO.hullPad;
      const ordered = [...levels.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
      const left = ordered.flatMap((v) => [`${v.l - pad} ${v.t - pad}`, `${v.l - pad} ${v.b + pad}`]);
      const right = [...ordered].reverse().flatMap((v) => [`${v.r + pad} ${v.b + pad}`, `${v.r + pad} ${v.t - pad}`]);
      const top = ordered[0]!;
      return {
        id: n.id,
        group: n.group as string,
        d: `M${[...left, ...right].join(' L')} Z`,
        lx: top.l - pad,
        ly: top.t - pad - 3,
      };
    });

  const scale = available ? Math.min(1, Math.max(MIN_SCALE, available / width)) : 1;

  return (
    <>
      <div className="viz-rt-box" ref={boxRef}>
        <div className="viz-rt-fit" style={{ width: width * scale, height: height * scale }}>
          <div
            className="viz-rt"
            data-panel-kind="rtree"
            data-scale={scale.toFixed(2)}
            style={{ width, height, transform: scale === 1 ? undefined : `scale(${scale})` }}
          >
            <svg className="viz-rt-svg" aria-hidden="true">
              {hulls.map((h) => (
                <g key={`hull-${h.id}`} data-group={h.group}>
                  <path d={h.d} className="viz-rt-hull" />
                  <text x={h.lx} y={h.ly} className="viz-rt-glabel">
                    {h.group}
                  </text>
                </g>
              ))}
              {visible.map((n) => {
                if (!n.parent) return null;
                const a = placed.get(n.parent);
                const b = placed.get(n.id);
                if (!a || !b) return null;
                const d = `M${a.cx} ${a.cy + a.h / 2} L${b.cx} ${b.cy - b.h / 2}`;
                return <Edge key={`e-${n.id}`} d={d} hot={n.state === 'active' || n.state === 'range'} />;
              })}
            </svg>
            {visible.map((n) => {
              const p = placed.get(n.id);
              return p ? <Node key={n.id} p={p} panelId={panelId} /> : null;
            })}
          </div>
        </div>
      </div>
      <div className="viz-muted" data-calls="true">
        {caption}
      </div>
    </>
  );
}
