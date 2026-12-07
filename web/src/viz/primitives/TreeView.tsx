/**
 * TreeView (VS-15, §6.1, VS-3, VS-53, VS-55): a tree in a tidy layout with 40px circles, scenario names under the
 * nodes, pointer tags above them, a per-node badge, level bands, an optional vertical mirror axis and an optional
 * dashed ghost tree beside the real one (a preview).
 *
 * Nodes keep their id when they move, so a subtree swap (a change of `children`) animates every moved node from its
 * old place to its new one along a curved arc (`swap`, 350 ms): nodes moving left arc up, nodes moving right arc down,
 * so the two subtrees' paths never overlap. Moved edges fade back in. Jumps and reduced motion place them instantly.
 * The tree scales down to fit its panel (to 50%), with room at the sides for tags, so 15 nodes fit a 1024px viewport
 * and never scroll sideways at 375px (VS-55).
 */
import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import type { TreeGhost, TreeNodeState, TreeViewState } from '../engine/schemas/tree';
import { EASING } from '../engine/timing';
import { CellValue } from './CellValue';
import { MOTION_CLASS, staggerStyle, useCompact, useMountValue, useVizMotion } from './motion';
import { APPEAR_ATTR, elementProps } from './overlay/elements';
import { StateCue } from './StateCue';
import { placeTree, treeEdges, treeGeo, TREE_TAG_H, type TreeGeo, type TreePlacement } from './treeGeometry';
import './viz.css';
import './TreeView.css';

export type TreeViewProps = {
  state: TreeViewState;
  panelId?: string;
  /** Play the staggered `enter` of all nodes on this frame, level by level (explainer Input). */
  enter?: boolean;
  /** Reserve the level-band gutter even on frames without bands (set when any frame of the sequence has them). */
  levelGutter?: boolean;
};

const MIN_SCALE = 0.5;
/** Room at each side for what sticks out of the outer nodes (pointer tags, ✓ cues), so the box never scrolls. */
const EDGE = 8;
/** Gap between the tree and its ghost, in slots (the mirror axis sits in the middle). */
const GHOST_GAP = 1.5;
const SWAP_MS = 350;

type Point = { cx: number; cy: number };

/**
 * Width available to the tree, for scaling it down to fit (VS-55). `mounted` is false while the empty view shows (it
 * has no measured box), so the observer attaches once a tree appears (custom input edited from [] to a full tree).
 */
function useAvailableWidth(ref: RefObject<HTMLDivElement | null>, mounted: boolean): number | null {
  const [width, setWidth] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth || null));
    ro.observe(el);
    setWidth(el.clientWidth || null);
    return () => ro.disconnect();
  }, [ref, mounted]);
  return width;
}

function centers(p: TreePlacement, g: TreeGeo, offsetX: number): Map<string, Point> {
  const out = new Map<string, Point>();
  for (const [id, at] of p.pos) {
    out.set(id, { cx: offsetX + at.x * g.slot + g.slot / 2, cy: g.top + at.depth * g.level + g.node / 2 });
  }
  return out;
}

function Node({
  node,
  at,
  g,
  panelId,
  enterIndex,
}: {
  node: TreeNodeState;
  at: Point;
  g: TreeGeo;
  panelId?: string;
  enterIndex: number | null;
}) {
  const motion = useVizMotion();
  const entering = useMountValue(enterIndex !== null && motion.effects);
  const ref = useRef<HTMLDivElement>(null);
  const prev = useRef<Point | null>(null);
  // `swap`: a moved node travels from its old place along an arc (left movers up, right movers down).
  useLayoutEffect(() => {
    const el = ref.current;
    const before = prev.current;
    prev.current = at;
    if (!el || !before || (before.cx === at.cx && before.cy === at.cy) || !motion.transitions) return;
    if (typeof el.animate !== 'function') return;
    const dx = before.cx - at.cx;
    const dy = before.cy - at.cy;
    const lift = (at.cx < before.cx ? -1 : 1) * Math.min(g.level * 0.45, 10 + Math.abs(dx) / 4);
    el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px)` },
        { transform: `translate(${dx / 2}px, ${dy / 2 + lift}px)` },
        { transform: 'translate(0px, 0px)' },
      ],
      { duration: SWAP_MS * motion.factor, easing: EASING },
    );
  }, [at, g.level, motion.transitions, motion.factor]);
  const appear = node.state === 'new' ? { [APPEAR_ATTR]: '' } : {};
  const style: CSSProperties = {
    left: at.cx - g.node / 2,
    top: at.cy - g.node / 2,
    width: g.node,
    height: g.node,
    ...(entering && enterIndex !== null ? staggerStyle(enterIndex, motion) : null),
  };
  return (
    <div
      ref={ref}
      className={`viz-cell viz-tree-node${entering ? ` ${MOTION_CLASS.enter}` : ''}`}
      data-state={node.state}
      data-node={node.id}
      style={style}
      {...elementProps(panelId, node.id)}
      {...appear}
    >
      <CellValue value={node.value} struck={node.state === 'rejected'} />
      {node.badge ? (
        <span className="viz-tree-badge" data-badge="true">
          {node.badge}
        </span>
      ) : null}
      <StateCue state={node.state} />
    </div>
  );
}

function Edge({ from, to, g, hot, ghost }: { from: Point; to: Point; g: TreeGeo; hot?: boolean; ghost?: boolean }) {
  const motion = useVizMotion();
  const animate = useMountValue(motion.transitions);
  const r = g.node / 2;
  const len = Math.hypot(to.cx - from.cx, to.cy - from.cy) || 1;
  const ux = (to.cx - from.cx) / len;
  const uy = (to.cy - from.cy) / len;
  const d = `M${from.cx + ux * r} ${from.cy + uy * r} L${to.cx - ux * r} ${to.cy - uy * r}`;
  return (
    <path
      d={d}
      className={animate && !ghost ? 'viz-tree-edge-in' : undefined}
      data-hot={hot ? 'true' : undefined}
      data-ghost={ghost ? 'true' : undefined}
    />
  );
}

function GhostTree({ ghost, g, offsetX }: { ghost: TreeGhost; g: TreeGeo; offsetX: number }) {
  const p = placeTree(ghost);
  const at = centers(p, g, offsetX);
  return (
    <>
      <svg className="viz-tree-svg" aria-hidden="true">
        {treeEdges(ghost).map(([a, b]) => {
          const pa = at.get(a);
          const pb = at.get(b);
          return pa && pb ? <Edge key={`g-${a}>${b}`} from={pa} to={pb} g={g} ghost /> : null;
        })}
      </svg>
      {ghost.nodes.map((n) => {
        const c = at.get(n.id);
        if (!c) return null;
        return (
          <div
            key={`ghost-${n.id}`}
            className="viz-tree-ghost"
            data-ghost-node={n.id}
            style={{ left: c.cx - g.node / 2, top: c.cy - g.node / 2, width: g.node, height: g.node }}
          >
            {n.value}
          </div>
        );
      })}
      {ghost.label ? (
        <span className="viz-tree-ghost-l" style={{ left: offsetX + (p.slots * g.slot) / 2, top: 2 }}>
          {ghost.label}
        </span>
      ) : null}
    </>
  );
}

export function TreeView({ state, panelId, enter = false, levelGutter = false }: TreeViewProps) {
  const compact = useCompact();
  const boxRef = useRef<HTMLDivElement>(null);
  const empty = state.root === null || state.nodes.length === 0;
  const available = useAvailableWidth(boxRef, !empty);

  if (empty || state.root === null) {
    return (
      <div className="viz-tree-box" data-panel-kind="tree" data-size={0}>
        <div className="viz-empty viz-tree-empty" data-empty="true">
          empty
        </div>
      </div>
    );
  }

  const placement = placeTree(state);
  const ghostPlacement = state.ghost ? placeTree(state.ghost) : null;
  const tagRows = Math.max(1, ...countBy(state.pointers.map((p) => p.node)));
  const named = state.nodes.some((n) => n.name);
  const depth = Math.max(placement.depth, ghostPlacement?.depth ?? 0);
  const g = treeGeo({ compact, named, depth, tagRows, gutter: levelGutter || state.levels !== undefined });
  const at = centers(placement, g, g.gutter);
  const treeW = placement.slots * g.slot;
  const ghostX = g.gutter + treeW + GHOST_GAP * g.slot;
  const width = ghostPlacement && ghostPlacement.slots > 0 ? ghostX + ghostPlacement.slots * g.slot : g.gutter + treeW;
  const height = g.top + (depth - 1) * g.level + g.node + (named ? 26 : 10);
  const scale = available ? Math.min(1, Math.max(MIN_SCALE, available / (width + 2 * EDGE))) : 1;
  const rootAt = at.get(state.root);
  const axisX = state.axis ? (ghostPlacement ? g.gutter + treeW + (GHOST_GAP * g.slot) / 2 : (rootAt?.cx ?? 0)) : null;
  const byId = new Map(state.nodes.map((n) => [n.id, n]));
  // Level-order index for the staggered `enter`, so nodes arrive level by level.
  const order = new Map(
    [...placement.pos.entries()].sort((a, b) => a[1].depth - b[1].depth || a[1].x - b[1].x).map(([id], k) => [id, k]),
  );
  const stacked = new Map<string, number>();

  return (
    <div className="viz-tree-box" ref={boxRef}>
      <div className="viz-tree-fit" style={{ width: (width + 2 * EDGE) * scale, height: height * scale }}>
        <div
          className={`viz-tree${compact ? ' viz-compact' : ''}`}
          data-panel-kind="tree"
          data-size={state.nodes.length}
          data-scale={scale.toFixed(2)}
          style={{ width, height, left: EDGE * scale, transform: scale === 1 ? undefined : `scale(${scale})` }}
        >
          {(state.levels ?? []).map((l) => (
            <div
              key={`level-${l.depth}`}
              className="viz-range viz-tree-level"
              data-state={l.state}
              data-depth={l.depth}
              style={{ left: 0, top: g.top + l.depth * g.level - 6, width: g.gutter + treeW, height: g.node + 12 }}
            >
              {l.label ? <span className="viz-tree-level-l">{l.label}</span> : null}
            </div>
          ))}
          {axisX !== null ? (
            <div className="viz-tree-axis" data-axis="true" style={{ left: axisX, top: 0, height }}>
              <span>mirror</span>
            </div>
          ) : null}
          {state.ghost ? <GhostTree ghost={state.ghost} g={g} offsetX={ghostX} /> : null}
          <svg className="viz-tree-svg" aria-hidden="true">
            {treeEdges(state).map(([a, b]) => {
              const pa = at.get(a);
              const pb = at.get(b);
              if (!pa || !pb) return null;
              const hot = byId.get(b)?.state === 'active' || byId.get(a)?.state === 'active';
              // Keyed by position too: an edge whose ends moved (a swap) remounts and fades back in.
              return <Edge key={`${a}>${b}@${pa.cx},${pb.cx},${pb.cy}`} from={pa} to={pb} g={g} hot={hot} />;
            })}
          </svg>
          {state.nodes.map((n) => {
            const c = at.get(n.id);
            if (!c) return null;
            return (
              <Node
                key={enter ? `${n.id}-enter` : n.id}
                node={n}
                at={c}
                g={g}
                panelId={panelId}
                enterIndex={enter ? (order.get(n.id) ?? 0) : null}
              />
            );
          })}
          {named
            ? state.nodes.map((n) => {
                const c = at.get(n.id);
                return n.name && c ? (
                  <span
                    key={`name-${n.id}`}
                    className="viz-tree-name"
                    style={{ left: c.cx, top: c.cy + g.node / 2 + 4 }}
                  >
                    {n.name}
                  </span>
                ) : null;
              })
            : null}
          {state.pointers.map((p) => {
            const c = at.get(p.node);
            if (!c) return null;
            const row = stacked.get(p.node) ?? 0;
            stacked.set(p.node, row + 1);
            return (
              <div
                key={p.name}
                className="viz-ptr viz-tree-ptr"
                data-primary={p.primary ? 'true' : undefined}
                data-node={p.node}
                data-level={row}
                style={{
                  top: c.cy - g.node / 2 - TREE_TAG_H - row * TREE_TAG_H,
                  transform: `translateX(${c.cx}px) translateX(-50%)`,
                }}
              >
                {p.name}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function countBy(keys: readonly string[]): number[] {
  const m = new Map<string, number>();
  for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
  return [...m.values()];
}
