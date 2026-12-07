/**
 * Problem card (FR-8..FR-11): summary, Input / Output rows (hover or focus highlights the matching explainer
 * element), collapsible constraints (open on desktop, closed below 640px), three example cards with a static mini
 * preview of the lead panel (answer elements `found`), the input → output line and the scenario line.
 */
import { forwardRef, useState } from 'react';
import type { ProblemDetail } from '@/api/types';
import { Icon, isIconName } from '@/components/ui/Icon';
import type { PanelState } from '@/viz/engine/types';
import { InlineCode } from './InlineCode';
import { matches, PHONE_QUERY } from './useMedia';

export type ExampleView = {
  label: string;
  line: string;
  scenarioTitle: string;
  scenarioIcon: string;
  /** The lead panel of the explainer's answer frame (drawn small). */
  preview: PanelState | null;
};

type MiniCell = { value: unknown; state?: string; exit?: boolean };

const cellText = (v: unknown) => (v === null || v === undefined ? '' : String(v));

/**
 * The lead panel drawn statically at small scale, answer elements in `found` (FR-11), per kind: array / string
 * cells, a series as bars, a linked list as nodes with their arrows, a DP table (or staircase) as cells.
 */
export function MiniPreview({ state }: { state: PanelState | null }) {
  if (!state) return null;
  if (state.kind === 'series') {
    const points = (state.points as Array<{ value: number; state: string }> | undefined) ?? [];
    if (!points.length) return null;
    const max = Math.max(1, ...points.map((p) => p.value));
    const min = Math.min(0, ...points.map((p) => p.value));
    return (
      <span className="sw-mini sw-mini-series" aria-hidden="true" data-kind="series">
        {points.map((p, i) => (
          <i key={i} data-found={p.state === 'found' ? 'true' : undefined} style={{ height: `${4 + Math.round((18 * (p.value - min)) / (max - min || 1))}px` }} />
        ))}
      </span>
    );
  }
  if (state.kind === 'list') {
    const nodes = (state.nodes as Array<{ id: string; value: unknown; state: string; next: string | null }> | undefined) ?? [];
    return (
      <span className="sw-mini sw-mini-list" aria-hidden="true" data-kind="list">
        {nodes.length === 0 ? <b>null</b> : null}
        {nodes.map((n, i) => {
          const after = nodes[i + 1];
          const sep = !after ? null : n.next === after.id ? '→' : after.next === n.id ? '←' : '·';
          return (
            <span key={n.id}>
              <i data-found={n.state === 'found' ? 'true' : undefined}>{cellText(n.value)}</i>
              {sep ? <b>{sep}</b> : null}
            </span>
          );
        })}
      </span>
    );
  }
  if (state.kind === 'dp') {
    const rows = (state.rows as Array<{ cells: MiniCell[] }> | undefined) ?? [];
    if (!rows.length) return null;
    if (state.mode === 'stairs') {
      // One bar per step, each higher than the one before (fixed 22px tall, like the series bars).
      const cells = rows[0]!.cells;
      const top = Math.max(1, cells.length - 1);
      return (
        <span className="sw-mini sw-mini-series sw-mini-stairs" aria-hidden="true" data-kind="dp">
          {cells.map((c, k) => (
            <i key={k} data-found={c.state === 'found' ? 'true' : undefined} style={{ height: `${6 + Math.round((16 * k) / top)}px` }} />
          ))}
        </span>
      );
    }
    return (
      <span className="sw-mini sw-mini-table" aria-hidden="true" data-kind="dp">
        {rows.map((r, k) => (
          <span key={k}>
            {r.cells.map((c, j) => (
              <i key={j} data-found={c.state === 'found' ? 'true' : undefined}>
                {cellText(c.value)}
              </i>
            ))}
          </span>
        ))}
      </span>
    );
  }
  if (state.kind === 'tree') return <MiniTree state={state} />;
  if (state.kind === 'timeline') return <MiniTimeline state={state} />;
  if (state.kind === 'lcs-strings') {
    // Two strings, one row each, matched characters `found`.
    const rows = ['top', 'bottom'].map((k) => ((state[k] as { cells?: MiniCell[] } | undefined)?.cells ?? []));
    if (!rows.some((r) => r.length)) return null;
    return (
      <span className="sw-mini sw-mini-table" aria-hidden="true" data-kind="lcs-strings">
        {rows.map((r, k) => (
          <span key={k}>
            {r.length === 0 ? <b>""</b> : null}
            {r.map((c, j) => (
              <i key={j} data-found={c.state === 'found' ? 'true' : undefined}>
                {cellText(c.value)}
              </i>
            ))}
          </span>
        ))}
      </span>
    );
  }
  const cells = ((state.cells as MiniCell[] | undefined) ?? []).filter((c) => !c.exit);
  if (!cells.length) return null;
  return (
    <span className="sw-mini" aria-hidden="true" data-kind={state.kind}>
      {cells.map((c, i) => (
        <i key={i} data-found={c.state === 'found' ? 'true' : undefined}>
          {cellText(c.value)}
        </i>
      ))}
    </span>
  );
}

type MiniTreeNode = { id: string; value: unknown; state?: string; children: Array<string | null> };

/** A binary tree as small circles: x by in-order position, y by depth; an empty tree reads "null". */
function MiniTree({ state }: { state: PanelState }) {
  const nodes = (state.nodes as MiniTreeNode[] | undefined) ?? [];
  const root = (state.root as string | null | undefined) ?? null;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const pos = new Map<string, { x: number; y: number }>();
  let col = 0;
  let depthMax = 0;
  const walk = (id: string | null, d: number) => {
    const n = id === null ? undefined : byId.get(id);
    if (!n || pos.has(n.id)) return;
    walk(n.children[0] ?? null, d + 1);
    pos.set(n.id, { x: col++, y: d });
    depthMax = Math.max(depthMax, d);
    for (const c of n.children.slice(1)) walk(c, d + 1);
  };
  walk(root, 0);
  if (pos.size === 0) {
    return (
      <span className="sw-mini sw-mini-list" aria-hidden="true" data-kind="tree">
        <b>null</b>
      </span>
    );
  }
  const DX = 18;
  const DY = 22;
  const R = 8;
  const px = (k: number) => R + 1 + k * DX;
  const py = (d: number) => R + 1 + d * DY;
  const edges = nodes.flatMap((n) => {
    const a = pos.get(n.id);
    return a ? n.children.flatMap((c) => (c && pos.get(c) ? [[a, pos.get(c)!] as const] : [])) : [];
  });
  return (
    <svg
      className="sw-mini sw-mini-tree"
      aria-hidden="true"
      data-kind="tree"
      width={px(col - 1) + R + 1}
      height={py(depthMax) + R + 1}
    >
      {edges.map(([a, b], k) => (
        <line key={k} x1={px(a.x)} y1={py(a.y)} x2={px(b.x)} y2={py(b.y)} />
      ))}
      {nodes.map((n) => {
        const p = pos.get(n.id);
        if (!p) return null;
        return (
          <g key={n.id} data-found={n.state === 'found' ? 'true' : undefined}>
            <circle cx={px(p.x)} cy={py(p.y)} r={R} />
            <text x={px(p.x)} y={py(p.y)} dy="0.35em" textAnchor="middle">
              {cellText(n.value)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

type MiniBar = { start: number; end: number; state?: string; lane?: number };

/** Interval bars, one lane each, with the merged output lane below in `found` (P12). */
function MiniTimeline({ state }: { state: PanelState }) {
  const axis = (state.axis as { min: number; max: number } | undefined) ?? { min: 0, max: 1 };
  const bars = [...((state.bars as MiniBar[] | undefined) ?? [])].sort((a, b) => (a.lane ?? 0) - (b.lane ?? 0));
  const output = (state.output as MiniBar[] | undefined) ?? [];
  if (!bars.length && !output.length) return null;
  const W = 120;
  const span = Math.max(1, axis.max - axis.min);
  const x = (v: number) => 2 + ((v - axis.min) / span) * (W - 4);
  const LANE = 5;
  const outY = bars.length * LANE + 4;
  const bar = (b: MiniBar, y: number, k: string, found: boolean) => (
    <rect key={k} data-found={found ? 'true' : undefined} x={x(b.start)} y={y} width={Math.max(3, x(b.end) - x(b.start))} height={found ? 5 : 3} rx={1.5} />
  );
  return (
    <svg className="sw-mini sw-mini-timeline" aria-hidden="true" data-kind="timeline" width={W} height={outY + (output.length ? 6 : 0)}>
      {bars.map((b, k) => bar(b, k * LANE, `b${k}`, false))}
      {output.map((b, k) => bar(b, outY, `o${k}`, true))}
    </svg>
  );
}

export type ProblemCardProps = {
  problem: ProblemDetail;
  examples: ExampleView[];
  /** Index of the selected example, or -1 for custom input. */
  active: number;
  onExample: (idx: number) => void;
  onIoFocus: (target: string | null) => void;
  /** Which explainer element each IO row highlights: input name → panel id or badge input. */
  ioTargets: Record<string, string>;
  headingId?: string;
};

export const ProblemCard = forwardRef<HTMLElement, ProblemCardProps>(function ProblemCard(
  { problem, examples, active, onExample, onIoFocus, ioTargets, headingId = 'sw-problem-h' },
  ref,
) {
  const [consOpen] = useState(() => !matches(PHONE_QUERY));
  const rows = [
    ...problem.io.inputs.map((f) => ({ key: f.name, name: f.name, type: f.type, description: f.description, output: false })),
    { key: 'output', name: 'Output', type: problem.io.output.type, description: problem.io.output.description, output: true },
  ];
  return (
    <section ref={ref} className="sw-card" aria-labelledby={headingId} data-testid="problem-card">
      <h2 id={headingId} className="sw-h2">
        The problem
      </h2>
      <p className="sw-sum">
        <InlineCode text={problem.summary} />
      </p>
      <ul className="sw-io" aria-label="Input and output" onMouseLeave={() => onIoFocus(null)}>
        {rows.map((r) => {
          const target = r.output ? 'output' : (ioTargets[r.key] ?? r.key);
          return (
            <li
              key={r.key}
              tabIndex={0}
              data-io-row={r.key}
              onMouseEnter={() => onIoFocus(target)}
              onFocus={() => onIoFocus(target)}
              onBlur={() => onIoFocus(null)}
            >
              {r.output ? <span className="sw-label">Output</span> : <code className="sw-code">{r.name}</code>}
              <span className="sw-chip">{r.type}</span>
              <span className="sw-t">{r.description}</span>
            </li>
          );
        })}
      </ul>
      <details className="sw-cons" open={consOpen}>
        <summary>Constraints</summary>
        <ul>
          {problem.constraints.map((c) => (
            <li key={c}>
              <InlineCode text={c} />
            </li>
          ))}
        </ul>
      </details>
      <h3 className="sw-label sw-exl">Examples</h3>
      <div className="sw-exs">
        {examples.map((ex, k) => (
          <button
            key={ex.label}
            type="button"
            className="sw-ex"
            aria-pressed={k === active}
            onClick={() => onExample(k)}
            data-testid={`example-${k + 1}`}
          >
            <span className="sw-ex-l">{ex.label}</span>
            <MiniPreview state={ex.preview} />
            <span className="sw-ex-o sw-mono">{ex.line}</span>
            <span className="sw-rwl">
              <Icon name={isIconName(ex.scenarioIcon) ? ex.scenarioIcon : 'info'} size={14} />
              {ex.scenarioTitle}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
});
