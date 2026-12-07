import { describe, expect, it } from 'vitest';
import '../engine/schemas/timeline';
import { panelElementIds, validatePanel } from '../engine/schemas/registry';
import { TIMELINE_SWEEP_ID, type TimelineViewState } from '../engine/schemas/timeline';
import { VISUAL_STATES, type VisualState } from '../engine/types';
import { panelView } from './panelViews';
import { describeTimeline } from './timelineDescribe';
import { barLabelPlace, eventRows, outputLabelRows, timelinePct, timelineTicks } from './timelineGeometry';
import { TimelineView } from './TimelineView';
import { renderInMotion } from './testUtils';
import { testAxe } from './testAxe';

const base = (over: Partial<TimelineViewState> = {}): TimelineViewState => ({
  kind: 'timeline',
  axis: { min: 8, max: 20 },
  bars: [
    { id: '0', start: 9, end: 11, state: 'default', lane: 0 },
    { id: '1', start: 14, end: 16, state: 'default', lane: 1 },
    { id: '2', start: 10, end: 12, state: 'default', lane: 2 },
  ],
  output: [],
  sweep: null,
  ...over,
});
const bars = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('.viz-tl-bar')];

describe('timeline schema (VS-21)', () => {
  it('accepts bars, output, events and a sweep; ids include the sweep only while it is shown', () => {
    const s = base({
      output: [{ id: 'm0', start: 9, end: 12, state: 'found' }],
      events: [{ id: 's0', at: 9, delta: 1, state: 'default', order: 1 }],
      sweep: { at: 10, label: 'start' },
    });
    expect(validatePanel(s)).toEqual({ ok: true, kind: 'timeline' });
    expect([...panelElementIds(s)]).toEqual(['0', '1', '2', 'm0', 's0', TIMELINE_SWEEP_ID]);
    expect([...panelElementIds(base())]).toEqual(['0', '1', '2']);
  });

  it('rejects reversed intervals, values off the axis, duplicate lanes or ids, and a bad axis', () => {
    const bad = (over: Partial<TimelineViewState>) => validatePanel(base(over));
    expect(
      bad({ bars: [{ id: '0', start: 5, end: 4, state: 'default', lane: 0 }], axis: { min: 0, max: 10 } }),
    ).toMatchObject({ ok: false });
    expect(bad({ output: [{ id: 'm0', start: 9, end: 21, state: 'found' }] })).toMatchObject({ ok: false });
    expect(
      bad({
        bars: [
          { id: '0', start: 9, end: 10, state: 'default', lane: 0 },
          { id: '1', start: 9, end: 10, state: 'default', lane: 0 },
        ],
      }),
    ).toMatchObject({ ok: false });
    expect(bad({ output: [{ id: '0', start: 9, end: 10, state: 'found' }] })).toMatchObject({ ok: false });
    expect(bad({ axis: { min: 5, max: 5 }, bars: [] })).toMatchObject({ ok: false });
    expect(bad({ sweep: { at: 30 } })).toMatchObject({ ok: false });
    expect(bad({ events: [{ id: TIMELINE_SWEEP_ID, at: 9, delta: 1, state: 'default' }] })).toMatchObject({
      ok: false,
    });
  });
});

describe('timeline geometry', () => {
  it('places values by percent, picks ticks and label sides, and stacks same-point events', () => {
    expect(timelinePct({ min: 8, max: 20 }, 14)).toBe(50);
    expect(timelineTicks({ min: 8, max: 20 }, false)).toEqual([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    expect(timelineTicks({ min: 0, max: 25 }, false)).toEqual([0, 5, 10, 15, 20, 25]);
    expect(timelineTicks({ min: 0, max: 24 }, true)).toEqual([0, 4, 8, 12, 16, 20, 24]);
    expect([barLabelPlace(0, 50), barLabelPlace(40, 90), barLabelPlace(5, 95)]).toEqual(['after', 'before', 'inside']);
    const ev = (id: string, at: number, order?: number) => ({
      id,
      at,
      delta: 1 as const,
      state: 'default' as const,
      ...(order ? { order } : {}),
    });
    expect(eventRows([ev('a', 4), ev('b', 4), ev('c', 7)])).toEqual({ rows: [0, 1, 0], count: 2 });
    expect(eventRows([ev('a', 4, 3), ev('b', 4, 2)])).toEqual({ rows: [1, 0], count: 2 });
    // Measured phone track (265px for 0…23, ~11.5px per unit): markers one unit apart would touch, so they alternate
    // rows; markers far apart share row 0.
    const near = eventRows([ev('a', 0), ev('b', 1), ev('c', 2), ev('d', 20)], { min: 0, max: 23 }, 265);
    expect(near.rows[0]).toBe(0);
    expect(near.rows[1]).not.toBe(near.rows[0]);
    expect(near.rows[2]).not.toBe(near.rows[1]);
    expect(near.rows[3]).toBe(0);
  });

  it('moves an output label down a row when it would touch its neighbour, and back up when there is room', () => {
    const axis = { min: 0, max: 24 };
    // 8 one-hour blocks two hours apart on a 300px phone lane: labels ~52px wide, centres 25px apart.
    const eight = Array.from({ length: 8 }, (_, k) => ({ start: 3 * k, end: 3 * k + 1 }));
    const rows = outputLabelRows(axis, eight, 300);
    expect(rows[0]).toBe(0);
    for (let k = 1; k < rows.length; k++) expect(rows[k]).not.toBe(rows[k - 1]);
    // Wide lane: everything on one row; unmeasured lane: row 0.
    expect(outputLabelRows(axis, eight, 2000)).toEqual(new Array(8).fill(0));
    expect(outputLabelRows(axis, eight, 0)).toEqual(new Array(8).fill(0));
  });
});

describe('TimelineView', () => {
  it('is registered for the "timeline" panel kind', () => {
    expect(panelView('timeline')).toBe(TimelineView);
  });

  it('draws each bar on its lane at its place on the number line, addressable by id', () => {
    const { container } = renderInMotion(<TimelineView state={base()} panelId="timeline" />);
    const b = bars(container);
    expect(b.map((x) => x.getAttribute('data-viz-el'))).toEqual(['0', '1', '2']);
    expect(b[1]?.style.left).toBe('50%');
    expect(b[0]?.parentElement?.style.transform).toBe('translateY(0px)');
    expect(b[2]?.parentElement?.style.transform).toBe('translateY(60px)');
    expect(container.querySelector('.viz-tl-blab')).toHaveTextContent('[9, 11]');
    expect([...container.querySelectorAll('.viz-tl-tick')].map((t) => t.textContent)).toContain('14');
  });

  it('a re-sorted lane moves the same element (move), not a new one', () => {
    const r = renderInMotion(<TimelineView state={base()} panelId="timeline" />, 'forward-one');
    const before = bars(r.container)[2];
    const sorted = base();
    sorted.bars[1]!.lane = 2;
    sorted.bars[2]!.lane = 1;
    r.rerenderIn(<TimelineView state={sorted} panelId="timeline" />);
    expect(bars(r.container)[2]).toBe(before);
    expect(before?.parentElement?.style.transform).toBe('translateY(30px)');
  });

  it('stretches an output bar in place and slides its end value; a new output bar enters', () => {
    const one = base({ output: [{ id: 'm0', start: 9, end: 11, state: 'active' }] });
    const r = renderInMotion(<TimelineView state={one} panelId="timeline" />, 'forward-one');
    const bar = r.container.querySelector<HTMLElement>('.viz-tl-obar');
    expect(r.container.querySelector('.viz-tl-olab')).toHaveTextContent('[9, 11]');
    r.rerenderIn(
      <TimelineView
        state={base({
          output: [
            { id: 'm0', start: 9, end: 12, state: 'active' },
            { id: 'm1', start: 14, end: 16, state: 'new' },
          ],
        })}
        panelId="timeline"
      />,
    );
    const out = [...r.container.querySelectorAll<HTMLElement>('.viz-tl-obar')];
    expect(out[0]).toBe(bar);
    expect(out[0]?.style.width).toBe('25%');
    expect(r.container.querySelector('.viz-tl-olab .viz-m-value')).toHaveTextContent('12');
    expect(out[1]).toHaveClass('viz-m-enter');
  });

  it('draws the sweep line with its label, and event markers +1 / −1 with their sorted order', () => {
    const s = base({
      sweep: { at: 10, label: 'point' },
      events: [
        { id: 's0', at: 9, delta: 1, state: 'done', order: 1 },
        { id: 'e0', at: 11, delta: -1, state: 'active', order: 3 },
        { id: 's2', at: 10, delta: 1, state: 'default', order: 2 },
      ],
    });
    const { container } = renderInMotion(<TimelineView state={s} panelId="timeline" />);
    const sweep = container.querySelector<HTMLElement>(`[data-viz-el="${TIMELINE_SWEEP_ID}"]`);
    expect(sweep).toHaveTextContent('point');
    expect(sweep?.style.left).toBe('16.6667%');
    const ev = [...container.querySelectorAll<HTMLElement>('.viz-tl-ev')];
    expect(ev.map((e) => e.textContent)).toEqual(['+1', '−1', '+1']);
    expect(ev[1]).toHaveAttribute('data-state', 'active');
    expect([...container.querySelectorAll('.viz-tl-evo')].map((o) => o.textContent)).toEqual(['1', '3', '2']);
  });

  it('drops the bars in, staggered, only on an animated explainer frame', () => {
    const a = renderInMotion(<TimelineView state={base()} enter />, 'forward-one');
    expect(bars(a.container).every((b) => b.classList.contains('viz-tl-drop'))).toBe(true);
    expect(bars(a.container)[2]?.style.getPropertyValue('--viz-delay')).toBe('80ms');
    a.unmount();
    const b = renderInMotion(<TimelineView state={base()} enter />, 'none');
    expect(bars(b.container).some((x) => x.classList.contains('viz-tl-drop'))).toBe(false);
  });

  it.each(VISUAL_STATES)('renders the %s state with its non-colour cue', (state: VisualState) => {
    const { container } = renderInMotion(
      <TimelineView state={base({ bars: [{ id: '0', start: 9, end: 11, state, lane: 0 }] })} />,
    );
    const bar = bars(container)[0]!;
    expect(bar).toHaveAttribute('data-state', state);
    expect(Boolean(bar.querySelector('[data-cue="check"]'))).toBe(state === 'found');
    expect(Boolean(bar.querySelector('[data-cue="best"]'))).toBe(state === 'ghost');
    expect(Boolean(container.querySelector('.viz-tl-blab s'))).toBe(state === 'rejected');
  });

  it('empty lanes and an empty output lane render their outline with "empty" (VS-53)', () => {
    const { container } = renderInMotion(<TimelineView state={base({ axis: { min: 0, max: 1 }, bars: [] })} />);
    const empties = [...container.querySelectorAll('[data-empty]')];
    expect(empties).toHaveLength(2);
    expect(empties.every((e) => e.textContent === 'empty')).toBe(true);
  });

  it('describes its state for the stage label (NFR-2)', () => {
    const s = base({ output: [{ id: 'm0', start: 9, end: 12, state: 'found' }], sweep: { at: 10 } });
    expect(describeTimeline('timeline', s)).toEqual([
      'timeline: [9, 11], [14, 16], [10, 12]',
      'merged: [9, 12]',
      'sweep at 10',
    ]);
  });

  it('has no serious axe violations', async () => {
    const { container } = renderInMotion(
      <div role="img" aria-label="timeline">
        <TimelineView
          state={base({ sweep: { at: 10, label: 'start' }, output: [{ id: 'm0', start: 9, end: 12, state: 'found' }] })}
        />
      </div>,
    );
    expect(await testAxe(container)).toEqual([]);
  });
});
