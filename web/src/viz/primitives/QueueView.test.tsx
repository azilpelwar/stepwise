import { describe, expect, it } from 'vitest';
import '../engine/schemas/queue';
import { panelElementIds, validatePanel } from '../engine/schemas/registry';
import { QUEUE_BACK_ID, QUEUE_FRONT_ID, type QueueViewState } from '../engine/schemas/queue';
import { VISUAL_STATES, type VisualState } from '../engine/types';
import { panelView } from './panelViews';
import { describeQueue } from './queueDescribe';
import { QueueView } from './QueueView';
import { renderInMotion } from './testUtils';
import { testAxe } from './testAxe';

const queue = (values: number[], over: Partial<QueueViewState> = {}): QueueViewState => ({
  kind: 'queue',
  items: values.map((value, k) => ({ id: `q${k}`, value, state: 'default' as VisualState })),
  ...over,
});
const items = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('.viz-queue-item')];

describe('queue schema (VS-13)', () => {
  it('accepts items front → back; ids are the items plus the "front" / "back" labels', () => {
    const s = queue([3, 8]);
    expect(validatePanel(s)).toEqual({ ok: true, kind: 'queue' });
    expect([...panelElementIds(s)]).toEqual(['q0', 'q1', QUEUE_FRONT_ID, QUEUE_BACK_ID]);
  });

  it('rejects duplicate and reserved ids, and leaving items behind staying ones', () => {
    expect(
      validatePanel({
        kind: 'queue',
        items: [
          { id: 'a', value: 1, state: 'default' },
          { id: 'a', value: 2, state: 'default' },
        ],
      }),
    ).toMatchObject({ ok: false });
    expect(validatePanel({ kind: 'queue', items: [{ id: QUEUE_BACK_ID, value: 1, state: 'default' }] })).toMatchObject({
      ok: false,
    });
    expect(
      validatePanel({
        kind: 'queue',
        items: [
          { id: 'a', value: 1, state: 'default' },
          { id: 'b', value: 2, state: 'default', exit: true },
        ],
      }),
    ).toMatchObject({ ok: false });
  });
});

describe('QueueView', () => {
  it('is registered for the "queue" panel kind', () => {
    expect(panelView('queue')).toBe(QueueView);
  });

  it('draws items front → back, addressable by id, with "front" and "back" labels', () => {
    const { container } = renderInMotion(<QueueView state={queue([3, 8, 1])} panelId="queue" />);
    expect(items(container).map((i) => i.textContent)).toEqual(['3', '8', '1']);
    expect(items(container)[0]).toHaveAttribute('data-viz-el', 'q0');
    expect(container.querySelector(`[data-viz-el="${QUEUE_FRONT_ID}"]`)).toHaveTextContent('front');
    expect(container.querySelector(`[data-viz-el="${QUEUE_BACK_ID}"]`)).toHaveTextContent('back');
    expect(container.querySelector('ol')).toHaveAttribute('aria-label', 'queue, front first');
  });

  it.each(VISUAL_STATES)('renders the %s state with its non-colour cue', (state: VisualState) => {
    const { container } = renderInMotion(
      <QueueView state={{ kind: 'queue', items: [{ id: 'a', value: 4, state }] }} />,
    );
    const item = items(container)[0]!;
    expect(item).toHaveAttribute('data-state', state);
    expect(Boolean(item.querySelector('[data-cue="check"]'))).toBe(state === 'found');
    expect(Boolean(item.querySelector('s'))).toBe(state === 'rejected');
  });

  it('an empty queue renders its outline with "empty" and keeps both labels (VS-53)', () => {
    const { container } = renderInMotion(<QueueView state={queue([])} panelId="queue" />);
    expect(container.querySelector('[data-empty]')).toHaveTextContent('empty');
    expect(container.querySelector(`[data-viz-el="${QUEUE_BACK_ID}"]`)).not.toBeNull();
  });

  it('a dequeued item leaves out of the front; it no longer counts as queued', () => {
    const s = queue([3, 8]);
    s.items[0]!.exit = true;
    const { container } = renderInMotion(<QueueView state={s} />);
    const slot = container.querySelector<HTMLElement>('.viz-queue-slot');
    expect(slot).toHaveAttribute('data-exit', 'true');
    expect(slot?.style.transform).toBe('translateX(-18px)');
    expect(slot?.style.opacity).toBe('0');
    expect(container.querySelector('[data-panel-kind="queue"]')).toHaveAttribute('data-size', '1');
    expect(describeQueue('queue', s)).toEqual(['queue: 8 (front first)']);
    expect(describeQueue('queue', queue([]))).toEqual(['queue: empty']);
  });

  it('an enqueued item appears when its fly lands and slides in only on an animated step', () => {
    const s: QueueViewState = { kind: 'queue', items: [{ id: 'a', value: 3, state: 'new', name: 'Ops' }] };
    const a = renderInMotion(<QueueView state={s} />, 'forward-one');
    expect(items(a.container)[0]).toHaveAttribute('data-viz-appear');
    expect(items(a.container)[0]).toHaveClass('viz-queue-in');
    expect(items(a.container)[0]).toHaveTextContent('Ops');
    a.unmount();
    const b = renderInMotion(<QueueView state={s} />, 'plain');
    expect(items(b.container)[0]).not.toHaveClass('viz-queue-in');
  });

  it('folds long queues into "+k more" at the back', () => {
    const { container } = renderInMotion(
      <QueueView state={queue([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])} maxVisible={10} />,
    );
    expect(items(container)).toHaveLength(10);
    expect(container.querySelector('.viz-queue-more')).toHaveTextContent('+2 more');
  });

  it('has no serious axe violations', async () => {
    const { container } = renderInMotion(
      <div role="img" aria-label="queue: 3, 8">
        <QueueView state={queue([3, 8])} />
      </div>,
    );
    expect(await testAxe(container)).toEqual([]);
  });
});
