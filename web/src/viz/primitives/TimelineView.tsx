/**
 * TimelineView (VS-21, §6.1, VS-53): a number line with interval bars on lanes, an output lane, a sweep line and
 * event markers (+1 / −1). Bars keep their element when they change lane, so a sort `move`s them; an output bar
 * stretches (`value` on its end label, scaleX `move`) or `enter`s; new event markers `enter`; the sweep line
 * slides (`move`). Positions are percentages of the track, so the panel always fits its width (VS-55).
 * The explainer's `enter` drops the bars onto their lanes in input order (`stagger`).
 */
import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import {
  TIMELINE_SWEEP_ID,
  type TimelineBar,
  type TimelineEvent,
  type TimelineOutputBar,
  type TimelineViewState,
} from '../engine/schemas/timeline';
import { CellValue } from './CellValue';
import { elementProps } from './overlay/elements';
import { useFlip } from './flip';
import { MOTION_CLASS, staggerStyle, useCompact, useMountValue, useVizMotion } from './motion';
import { StateCue } from './StateCue';
import {
  TIMELINE_EVENT_ROW,
  TIMELINE_LANE,
  barLabelPlace,
  eventRows,
  intervalText,
  outputLabelRows,
  timelinePct,
  timelineTicks,
} from './timelineGeometry';
import './viz.css';
import './TimelineView.css';

export type TimelineViewProps = {
  state: TimelineViewState;
  panelId?: string;
  /** Drop every bar in on this frame, staggered in input order (explainer Input). */
  enter?: boolean;
};

type Axis = TimelineViewState['axis'];

function BarLabel({ bar, place, style }: { bar: TimelineBar; place: string; style?: CSSProperties }) {
  return (
    <span className="viz-tl-blab" data-place={place} style={style}>
      {bar.name ? <small>{bar.name}</small> : null}
      <CellValue value={intervalText(bar.start, bar.end)} struck={bar.state === 'rejected'} />
    </span>
  );
}

function Bar({
  bar,
  axis,
  laneH,
  panelId,
  enterIndex,
}: {
  bar: TimelineBar;
  axis: Axis;
  laneH: number;
  panelId?: string;
  enterIndex: number | null;
}) {
  const motion = useVizMotion();
  const dropping = useMountValue(enterIndex !== null && motion.effects);
  const s = timelinePct(axis, bar.start);
  const e = timelinePct(axis, bar.end);
  const place = barLabelPlace(s, e);
  const dropStyle = dropping && enterIndex !== null ? (staggerStyle(enterIndex, motion) as CSSProperties) : {};
  const barRef = useRef<HTMLDivElement>(null);
  useFlip(barRef, `${s},${e}`, { scale: true, counter: '.viz-tl-blab, .viz-check' });
  return (
    <div
      className="viz-tl-row"
      data-lane={bar.lane}
      style={{ height: laneH, transform: `translateY(${bar.lane * laneH}px)` }}
    >
      <div
        ref={barRef}
        className={`viz-cell viz-tl-bar${dropping ? ' viz-tl-drop' : ''}`}
        data-state={bar.state}
        data-start={bar.start}
        data-end={bar.end}
        style={{ left: `${s}%`, width: `${e - s}%`, ...dropStyle }}
        {...elementProps(panelId, bar.id)}
      >
        {place === 'inside' ? <BarLabel bar={bar} place={place} /> : null}
        <StateCue state={bar.state} />
      </div>
      {place === 'after' ? <BarLabel bar={bar} place={place} style={{ left: `calc(${e}% + 10px)` }} /> : null}
      {place === 'before' ? <BarLabel bar={bar} place={place} style={{ right: `calc(${100 - s}% + 10px)` }} /> : null}
    </div>
  );
}

function OutputBar({ bar, axis, row, panelId }: { bar: TimelineOutputBar; axis: Axis; row: number; panelId?: string }) {
  const motion = useVizMotion();
  const entering = useMountValue(motion.effects);
  const s = timelinePct(axis, bar.start);
  const e = timelinePct(axis, bar.end);
  const barRef = useRef<HTMLDivElement>(null);
  const labRef = useRef<HTMLSpanElement>(null);
  useFlip(barRef, `${s},${e}`, { scale: true, counter: '.viz-check' });
  useFlip(labRef, `${s + e},${row}`);
  return (
    <>
      <div
        ref={barRef}
        className={`viz-cell viz-tl-obar${entering ? ` ${MOTION_CLASS.enter}` : ''}`}
        data-state={bar.state}
        data-start={bar.start}
        data-end={bar.end}
        style={{ left: `${s}%`, width: `${e - s}%` }}
        {...elementProps(panelId, bar.id)}
      >
        <StateCue state={bar.state} />
      </div>
      <span
        ref={labRef}
        className="viz-tl-olab"
        data-state={bar.state}
        style={{ left: `${(s + e) / 2}%`, top: 24 + row * OUTPUT_LABEL_ROW }}
        data-row={row}
      >
        [{bar.start}, <CellValue value={bar.end} struck={bar.state === 'rejected'} />]
      </span>
    </>
  );
}

function EventMarker({
  event,
  axis,
  row,
  rowH,
  panelId,
}: {
  event: TimelineEvent;
  axis: Axis;
  row: number;
  rowH: number;
  panelId?: string;
}) {
  const motion = useVizMotion();
  const entering = useMountValue(motion.effects);
  const ref = useRef<HTMLDivElement>(null);
  useFlip(ref, String(event.at));
  return (
    <div
      ref={ref}
      className="viz-tl-evw"
      data-row={row}
      style={{ left: `${timelinePct(axis, event.at)}%`, transform: `translateY(${row * rowH}px)` }}
    >
      <div
        className={`viz-cell viz-tl-ev${entering ? ` ${MOTION_CLASS.enter}` : ''}`}
        data-state={event.state}
        data-delta={event.delta}
        {...elementProps(panelId, event.id)}
      >
        <CellValue value={event.delta > 0 ? '+1' : '−1'} struck={event.state === 'rejected'} />
        <StateCue state={event.state} />
      </div>
      {event.order !== undefined ? <span className="viz-tl-evo">{event.order}</span> : null}
    </div>
  );
}

/** The sweep line: slides along the track (`move`, by transform). */
function Sweep({
  sweep,
  axis,
  panelId,
}: {
  sweep: NonNullable<TimelineViewState['sweep']>;
  axis: Axis;
  panelId?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const at = timelinePct(axis, sweep.at);
  useFlip(ref, String(at));
  return (
    <div
      ref={ref}
      className="viz-tl-sweep"
      data-at={sweep.at}
      style={{ left: `${at}%` }}
      {...elementProps(panelId, TIMELINE_SWEEP_ID)}
    >
      {sweep.label ? (
        <span className="viz-ptr viz-tl-sweepl" data-primary="true">
          {sweep.label}
        </span>
      ) : null}
    </div>
  );
}

/** Extra height of each additional output-label row (labels that would touch move down a row). */
const OUTPUT_LABEL_ROW = 16;

/** Width of an element, kept up to date (0 until measured, e.g. in jsdom). */
function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    if (typeof ResizeObserver !== 'function') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

export function TimelineView({ state, panelId, enter = false }: TimelineViewProps) {
  const compact = useCompact();
  const { axis, bars, output } = state;
  const [laneRef, laneWidth] = useWidth<HTMLDivElement>();
  const labelRows = outputLabelRows(axis, output, laneWidth);
  const labelRowCount = Math.max(1, ...labelRows.map((r) => r + 1));
  const laneH = compact ? TIMELINE_LANE.compact : TIMELINE_LANE.normal;
  const events = state.events;
  const ordered = (events ?? []).some((e) => e.order !== undefined);
  const rowH = ordered ? TIMELINE_EVENT_ROW.ordered : TIMELINE_EVENT_ROW.plain;
  const stacks = eventRows(events ?? [], axis, laneWidth);
  return (
    <div className={`viz-tl${compact ? ' viz-compact' : ''}`} data-panel-kind="timeline" data-bars={bars.length}>
      <div className="viz-tl-track">
        <div className="viz-tl-lanes" style={{ height: Math.max(1, bars.length) * laneH }}>
          {bars.length === 0 ? (
            <div className="viz-empty viz-tl-empty" data-empty="true">
              empty
            </div>
          ) : (
            bars.map((b, k) => (
              <Bar
                key={enter ? `${b.id}-enter` : b.id}
                bar={b}
                axis={axis}
                laneH={laneH}
                panelId={panelId}
                enterIndex={enter ? k : null}
              />
            ))
          )}
        </div>
        <div className="viz-tl-axis" aria-hidden="true">
          {timelineTicks(axis, compact).map((v) => (
            <span key={v} className="viz-tl-tick" style={{ left: `${timelinePct(axis, v)}%` }}>
              {v}
            </span>
          ))}
        </div>
        {events ? (
          <div className="viz-tl-events" data-rows={stacks.count} style={{ height: Math.max(1, stacks.count) * rowH }}>
            {events.map((e, k) => (
              <EventMarker key={e.id} event={e} axis={axis} row={stacks.rows[k] ?? 0} rowH={rowH} panelId={panelId} />
            ))}
          </div>
        ) : null}
        <div className="viz-tl-out">
          <div className="viz-tl-outl">{state.outputLabel ?? 'merged'}</div>
          <div className="viz-tl-olane" ref={laneRef} style={{ height: 42 + (labelRowCount - 1) * OUTPUT_LABEL_ROW }}>
            {output.length === 0 ? (
              <div className="viz-empty viz-tl-oempty" data-empty="true">
                empty
              </div>
            ) : (
              output.map((b, k) => (
                <OutputBar key={b.id} bar={b} axis={axis} row={labelRows[k] ?? 0} panelId={panelId} />
              ))
            )}
          </div>
        </div>
        {state.sweep ? <Sweep sweep={state.sweep} axis={axis} panelId={panelId} /> : null}
      </div>
    </div>
  );
}
