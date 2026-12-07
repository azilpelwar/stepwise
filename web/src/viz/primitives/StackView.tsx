/**
 * StackView (VS-12, §6.1, VS-53): a vertical stack drawn as an open-top container, items bottom → top, with a
 * "top" tag beside the top item. A pushed item drops in from above (and appears as its `fly` lands); a popped item
 * (`exit`) rises up and out. An empty stack shows its outline with "empty". Deep stacks show the top `maxVisible`
 * items and a "+k below" stub so the panel stays short.
 */
import type { CSSProperties } from 'react';
import { STACK_TOP_ID, stackTop, type StackItem, type StackViewState } from '../engine/schemas/stack';
import { CellValue } from './CellValue';
import { APPEAR_ATTR, elementProps } from './overlay/elements';
import { useCompact, useMountValue, useVizMotion } from './motion';
import { StateCue } from './StateCue';
import './viz.css';
import './StackView.css';

export type StackViewProps = {
  state: StackViewState;
  panelId?: string;
  /** Items shown before the rest folds into "+k below" (default 8). */
  maxVisible?: number;
};

function Item({ item, panelId, isTop }: { item: StackItem; panelId?: string; isTop: boolean }) {
  const motion = useVizMotion();
  // A pushed item drops in from above on an animated forward step; jumps render it in place.
  const pushing = useMountValue(motion.effects && !item.exit);
  const appear = item.state === 'new' ? { [APPEAR_ATTR]: '' } : {};
  const style: CSSProperties | undefined = item.exit ? { transform: 'translateY(-18px)', opacity: 0 } : undefined;
  return (
    <div className="viz-stack-row" data-exit={item.exit ? 'true' : undefined} style={style}>
      <div
        className={`viz-cell viz-stack-item${pushing ? ' viz-stack-push' : ''}`}
        data-state={item.state}
        data-exit={item.exit ? 'true' : undefined}
        {...elementProps(panelId, item.id)}
        {...appear}
      >
        <CellValue value={item.value} struck={item.state === 'rejected'} />
        {item.name ? <small>{item.name}</small> : null}
        <StateCue state={item.state} />
      </div>
      {isTop ? <TopTag panelId={panelId} /> : null}
    </div>
  );
}

function TopTag({ panelId }: { panelId?: string }) {
  return (
    <span className="viz-stack-top" {...elementProps(panelId, STACK_TOP_ID)}>
      top
    </span>
  );
}

export function StackView({ state, panelId, maxVisible = 8 }: StackViewProps) {
  const compact = useCompact();
  const top = stackTop(state);
  const staying = state.items.filter((i) => !i.exit).length;
  const hidden = Math.max(0, staying - maxVisible);
  // Bottom → top; the oldest `hidden` staying items fold into the stub.
  let skipped = 0;
  const shown = state.items.filter((item) => {
    if (item.exit || skipped >= hidden) return true;
    skipped++;
    return false;
  });
  const rows = [...shown].reverse();
  return (
    <div className={`viz-stack${compact ? ' viz-compact' : ''}`} data-panel-kind="stack" data-size={staying}>
      <div className="viz-stack-col">
        {rows.map((item) => (
          <Item key={item.id} item={item} panelId={panelId} isTop={item === top} />
        ))}
        {staying === 0 ? (
          <div className="viz-stack-row">
            <div className="viz-empty viz-stack-empty" data-empty="true">
              empty
            </div>
            <TopTag panelId={panelId} />
          </div>
        ) : null}
        {hidden > 0 ? (
          <div className="viz-stack-row">
            <div className="viz-stack-more">+{hidden} below</div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
