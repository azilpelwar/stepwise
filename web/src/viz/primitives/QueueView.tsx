/**
 * QueueView (VS-13, §6.1, VS-53): a horizontal queue, front on the left, back on the right, with "front" and "back"
 * labels under the ends. A new item enters at the back (and appears as its `fly` lands); a dequeued item (`exit`)
 * leaves out of the front to the left. An empty queue shows its outline with "empty". Long queues show the first
 * `maxVisible` items and a "+k more" stub at the back so the panel stays one row.
 */
import type { CSSProperties } from 'react';
import {
  QUEUE_BACK_ID,
  QUEUE_FRONT_ID,
  queueStaying,
  type QueueItem,
  type QueueViewState,
} from '../engine/schemas/queue';
import { CellValue } from './CellValue';
import { useCompact, useMountValue, useVizMotion } from './motion';
import { APPEAR_ATTR, elementProps } from './overlay/elements';
import { StateCue } from './StateCue';
import './viz.css';
import './QueueView.css';
import { FitToWidth } from './FitToWidth';

export type QueueViewProps = {
  state: QueueViewState;
  panelId?: string;
  /** Items shown before the rest folds into "+k more" (default 10). */
  maxVisible?: number;
};

function Item({ item, panelId }: { item: QueueItem; panelId?: string }) {
  const motion = useVizMotion();
  // An enqueued item slides in at the back on an animated forward step; jumps render it in place.
  const entering = useMountValue(motion.effects && !item.exit);
  const appear = item.state === 'new' ? { [APPEAR_ATTR]: '' } : {};
  const style: CSSProperties | undefined = item.exit ? { transform: 'translateX(-18px)', opacity: 0 } : undefined;
  return (
    <li className="viz-queue-slot" data-exit={item.exit ? 'true' : undefined} style={style}>
      <div
        className={`viz-cell viz-queue-item${entering ? ' viz-queue-in' : ''}`}
        data-state={item.state}
        {...elementProps(panelId, item.id)}
        {...appear}
      >
        <CellValue value={item.value} struck={item.state === 'rejected'} />
        {item.name ? <small>{item.name}</small> : null}
        <StateCue state={item.state} />
      </div>
    </li>
  );
}

export function QueueView({ state, panelId, maxVisible = 10 }: QueueViewProps) {
  const compact = useCompact();
  const staying = queueStaying(state).length;
  const hidden = Math.max(0, staying - maxVisible);
  // Front → back; the last `hidden` staying items fold into the stub at the back.
  let kept = 0;
  const shown = state.items.filter((item) => {
    if (item.exit) return true;
    kept++;
    return kept <= maxVisible;
  });
  return (
    // VS-55: a queue may not scroll sideways, so below 640px it zooms to fit as well.
    <FitToWidth compactFloor={0.55}>
      <div className={`viz-queue${compact ? ' viz-compact' : ''}`} data-panel-kind="queue" data-size={staying}>
        <ol className="viz-queue-row" aria-label="queue, front first">
          {shown.map((item) => (
            <Item key={item.id} item={item} panelId={panelId} />
          ))}
          {staying === 0 ? (
            <li className="viz-queue-slot">
              <div className="viz-empty viz-queue-empty" data-empty="true">
                empty
              </div>
            </li>
          ) : null}
          {hidden > 0 ? (
            <li className="viz-queue-slot">
              <div className="viz-queue-more">+{hidden} more</div>
            </li>
          ) : null}
        </ol>
        <div className="viz-queue-ends">
          <span className="viz-queue-end" {...elementProps(panelId, QUEUE_FRONT_ID)}>
            front
          </span>
          <span className="viz-queue-end" {...elementProps(panelId, QUEUE_BACK_ID)}>
            back
          </span>
        </div>
      </div>
    </FitToWidth>
  );
}
