/**
 * SeriesView (VS-24): a line through points over days with index labels and scenario names, pointer tags, a
 * labelled reference line that slides (`move`, "min so far"), a dashed guide line, vertical profit brackets (a
 * `ghost` one keeps the best), curved arrows (a `rejected` back-arrow) and a left-to-right time arrow. `mode: 'step'`
 * draws a step line (P12: active-interval count). Points are addressable by index for effects.
 * Below the available width the chart scales down to fit (no horizontal scroll, VS-55).
 */
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { SeriesArrow, SeriesBracket, SeriesLine, SeriesPoint, SeriesViewState } from '../engine/schemas/series';
import { boundLabel } from './arrayGeometry';
import { CellValue } from './CellValue';
import { elementProps } from './overlay/elements';
import { useFlip } from './flip';
import { MOTION_CLASS, staggerStyle, useCompact, useMountValue, useVizMotion } from './motion';
import {
  SERIES_POINTER_STEP,
  arrowCurve,
  bracketBox,
  bracketSlots,
  seriesGeometry,
  seriesPath,
  seriesPointerLevels,
  seriesX,
  seriesY,
  type SeriesGeometry,
} from './seriesGeometry';
import { StateCue } from './StateCue';
import './viz.css';
import './SeriesView.css';

export type SeriesViewProps = {
  state: SeriesViewState;
  panelId?: string;
  /** Play the staggered `enter` of all points on this frame (explainer Input). */
  enter?: boolean;
};

function Point({
  point,
  index,
  g,
  panelId,
  enterIndex,
}: {
  point: SeriesPoint;
  index: number;
  g: SeriesGeometry;
  panelId?: string;
  enterIndex: number | null;
}) {
  const motion = useVizMotion();
  const entering = useMountValue(enterIndex !== null && motion.effects);
  return (
    <div
      className="viz-sp"
      style={{ transform: `translate(${seriesX(g, index)}px, ${seriesY(g, point.value)}px)` }}
      data-index={index}
      data-point-state={point.state}
    >
      <div
        className={`viz-sp-in${entering ? ` ${MOTION_CLASS.enter}` : ''}`}
        style={entering && enterIndex !== null ? (staggerStyle(enterIndex, motion) as CSSProperties) : undefined}
      >
        <span className="viz-sp-v">
          <CellValue value={point.value} struck={point.state === 'rejected'} />
        </span>
        <span className="viz-sp-dot" data-state={point.state} {...elementProps(panelId, index)}>
          <StateCue state={point.state} />
        </span>
      </div>
    </div>
  );
}

function Line({ line, g }: { line: SeriesLine; g: SeriesGeometry }) {
  return (
    <div
      className="viz-sl"
      data-kind={line.kind}
      data-line={line.id}
      style={{ left: g.padL, width: g.n * g.S, transform: `translateY(${seriesY(g, line.value)}px)` }}
    >
      {line.label ? <span className="viz-sl-l">{line.label}</span> : null}
    </div>
  );
}

function Bracket({
  b,
  g,
  values,
  slot,
}: {
  b: SeriesBracket;
  g: SeriesGeometry;
  values: readonly number[];
  slot: number;
}) {
  const motion = useVizMotion();
  const appear = useMountValue(motion.transitions);
  const box = bracketBox(g, b, values, slot);
  const connector = box.fromX < box.x - 8;
  // The bracket follows its points by a FLIP transform (translate + scaleY), not a top/height/left transition (VS-34).
  const ref = useRef<HTMLDivElement>(null);
  useFlip(ref, { x: box.x, y: box.top, w: 7, h: box.height }, { scale: true, counter: '.viz-sb-l' });
  return (
    <>
      {connector ? (
        <div
          className="viz-sb-c"
          data-state={b.state}
          style={{ left: box.fromX + 9, width: box.x - box.fromX - 9, top: box.fromY }}
        />
      ) : null}
      <div
        ref={ref}
        className={`viz-sb${appear ? ` ${MOTION_CLASS.emphasize}` : ''}`}
        data-state={b.state}
        data-from={b.from}
        data-to={b.to}
        style={{ left: box.x, top: box.top, height: box.height }}
      >
        <span className="viz-sb-l" data-state={b.state} data-place={box.height >= 28 ? 'on' : 'beside'}>
          {b.label}
        </span>
      </div>
    </>
  );
}

const ARROW_COLOUR: Record<SeriesArrow['state'], string> = {
  found: 'var(--ds-success)',
  rejected: 'var(--ds-danger)',
  compare: 'var(--ds-accent)',
};

function ArrowPaths({ a, g, values }: { a: SeriesArrow; g: SeriesGeometry; values: readonly number[] }) {
  const motion = useVizMotion();
  const animate = useMountValue(motion.transitions);
  const c = arrowCurve(g, a, values);
  const dashed = a.state === 'rejected';
  return (
    <g data-arrow={`${a.from}-${a.to}`} data-state={a.state} style={{ stroke: ARROW_COLOUR[a.state] }}>
      <path
        d={c.d}
        pathLength={1}
        className={animate ? (dashed ? 'viz-m-connect-fade' : MOTION_CLASS.connect) : undefined}
        style={{ strokeDasharray: dashed ? '0.04 0.03' : '1 1' }}
      />
      <path d={c.head} />
    </g>
  );
}

/** Scale that fits `width` into the wrapper. `mounted` re-attaches the observer when the wrapper first renders (an
 * empty series renders no wrapper, so a panel that starts empty must measure once its first point appears). */
function useFitScale(width: number, mounted: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setAvail(el.clientWidth);
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mounted]);
  return { ref, scale: avail > 0 && avail < width ? avail / width : 1 };
}

export function SeriesView({ state, panelId, enter = false }: SeriesViewProps) {
  const compact = useCompact();
  const motion = useVizMotion();
  const g = seriesGeometry(state, compact);
  const { ref, scale } = useFitScale(g.width, state.points.length > 0);
  const animatePath = useMountValue(motion.transitions && enter);
  const n = state.points.length;

  if (n === 0) {
    return (
      <div className="viz-empty viz-series-empty" data-empty="true" data-panel-kind="series">
        empty
      </div>
    );
  }

  const values = state.points.map((p) => p.value);
  const pointers = state.pointers ?? [];
  const levels = seriesPointerLevels(pointers);
  const brackets = state.brackets ?? [];
  const slots = bracketSlots(brackets);
  const arrows = state.arrows ?? [];
  const mode = state.mode ?? 'line';
  const boxStyle: CSSProperties = {
    width: g.width,
    height: g.height,
    ...(scale < 1 ? { transform: `scale(${scale})`, transformOrigin: 'top left' } : null),
  };
  const t0 = seriesX(g, 0) - g.S / 2 + 4;
  const t1 = seriesX(g, n - 1) + g.S / 2;

  return (
    <div className="viz-series-fit" ref={ref}>
      <div style={{ width: g.width * scale, height: g.height * scale, margin: '0 auto' }}>
        <div
          className={`viz-series${compact ? ' viz-compact' : ''}`}
          style={boxStyle}
          data-panel-kind="series"
          data-mode={mode}
          data-scale={scale < 1 ? scale.toFixed(3) : undefined}
        >
          <div className="viz-s-axis" style={{ left: g.padL, width: g.n * g.S, top: g.axisY }} />
          {(state.lines ?? []).map((l) => (
            <Line key={l.id} line={l} g={g} />
          ))}
          <svg className="viz-s-svg" width={g.width} height={g.height} aria-hidden="true">
            <path
              key={`${n}-${enter ? 'enter' : 'line'}`}
              className={`viz-s-line${animatePath ? ` ${MOTION_CLASS.connect}` : ''}`}
              d={seriesPath(g, values, mode)}
              pathLength={animatePath ? 1 : undefined}
              data-mode={mode}
            />
            {arrows.map((a) => (
              <ArrowPaths key={`${a.from}-${a.to}-${a.state}`} a={a} g={g} values={values} />
            ))}
            {state.timeArrow ? (
              <g className="viz-s-time" data-hidden={state.timeArrow.hidden ? 'true' : undefined}>
                <path d={`M ${t0} ${g.timeTop + 6} H ${t1}`} />
                <path d={`M ${t1 - 7} ${g.timeTop + 2} L ${t1} ${g.timeTop + 6} L ${t1 - 7} ${g.timeTop + 10}`} />
              </g>
            ) : null}
          </svg>
          {brackets.map((b, k) => (
            <Bracket key={`${b.state}-${b.from}-${b.to}`} b={b} g={g} values={values} slot={slots[k] ?? 0} />
          ))}
          {state.points.map((p, k) => (
            <Point
              key={enter ? `${k}-enter` : k}
              point={p}
              index={k}
              g={g}
              panelId={panelId}
              enterIndex={enter ? k : null}
            />
          ))}
          {state.points.map((p, k) => (
            <span key={`ix-${k}`} className="viz-s-ix" style={{ left: seriesX(g, k), top: g.indexTop }}>
              {p.label ?? k}
            </span>
          ))}
          {state.points.map((p, k) =>
            p.name ? (
              <span key={`nm-${k}`} className="viz-s-name" style={{ left: seriesX(g, k), top: g.nameTop }}>
                {p.name}
              </span>
            ) : null,
          )}
          {arrows.map((a) => {
            if (!a.label) return null;
            const c = arrowCurve(g, a, values);
            return (
              <span
                key={`al-${a.from}-${a.to}`}
                className="viz-arcl viz-s-al"
                data-state={a.state}
                style={{ left: c.labelX, top: c.labelY - 12 }}
              >
                {a.label}
              </span>
            );
          })}
          {state.timeArrow ? (
            <span
              className="viz-s-timel"
              data-hidden={state.timeArrow.hidden ? 'true' : undefined}
              style={{ left: (t0 + t1) / 2, top: g.timeTop + 9 }}
            >
              {state.timeArrow.label}
            </span>
          ) : null}
          {pointers.map((p, k) => {
            const bound = boundLabel(p.index, n);
            return (
              <div
                key={p.name}
                className="viz-ptr"
                data-primary={p.primary ? 'true' : undefined}
                data-index={p.index}
                data-level={levels[k]}
                title={bound ?? undefined}
                style={{
                  top: g.ptrTop - (levels[k] ?? 0) * SERIES_POINTER_STEP,
                  transform: `translateX(${seriesX(g, p.index)}px) translateX(-50%)`,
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
