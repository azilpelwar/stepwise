/**
 * BucketView (VS-23, §6.1, VS-3, VS-53): labelled bins holding items.
 * - `shelves`: one shelf per bin, the first bin at the bottom (frequency 1 … n, highest on top). Items drop onto their
 *   shelf (appearing as their `fly` lands); pointer tags (e.g. `freq`) mark the shelf being read, which gets a
 *   `range` band with bracket ends.
 * - `columns`: one column per bin, items stacked upward, the label under the column (equal values grouped by count).
 * Bins with no items keep their shelf or column outline; a panel whose bins are all empty says "empty".
 */
import type { CSSProperties } from 'react';
import { bucketBinId, type BucketBin, type BucketItem, type BucketViewState } from '../engine/schemas/bucket';
import { CellValue } from './CellValue';
import { FitToWidth } from './FitToWidth';
import { APPEAR_ATTR, elementProps } from './overlay/elements';
import { useCompact, useMountValue, useVizMotion } from './motion';
import { StateCue } from './StateCue';
import './viz.css';
import './BucketView.css';

export type BucketViewProps = {
  state: BucketViewState;
  panelId?: string;
};

function Item({ item, panelId, stagger }: { item: BucketItem; panelId?: string; stagger?: number }) {
  const motion = useVizMotion();
  // An item placed on this step drops onto its shelf; jumps render it in place.
  const dropping = useMountValue(motion.effects);
  const appear = item.state === 'new' ? { [APPEAR_ATTR]: '' } : {};
  const style =
    stagger !== undefined && dropping
      ? ({ '--viz-delay': `${Math.min(400, stagger * 40)}ms` } as CSSProperties)
      : undefined;
  return (
    <div
      className={`viz-cell viz-bk-item${dropping ? ' viz-bk-drop' : ''}`}
      data-state={item.state}
      style={style}
      {...elementProps(panelId, item.id)}
      {...appear}
    >
      <CellValue value={item.value} struck={item.state === 'rejected'} />
      {item.name ? <small>{item.name}</small> : null}
      <StateCue state={item.state} />
    </div>
  );
}

function Tags({ names }: { names: Array<{ name: string; primary?: boolean }> }) {
  return (
    <span className="viz-bk-tags">
      {names.map((p) => (
        <span key={p.name} className="viz-bk-ptr" data-primary={p.primary ? 'true' : undefined}>
          {p.name}
        </span>
      ))}
    </span>
  );
}

function Shelf({
  bin,
  index,
  state,
  panelId,
}: {
  bin: BucketBin;
  index: number;
  state: BucketViewState;
  panelId?: string;
}) {
  const tags = state.pointers.filter((p) => p.index === index);
  return (
    <div
      className="viz-bk-shelf"
      data-state={bin.state}
      data-bin={bin.id}
      {...elementProps(panelId, bucketBinId(bin.id))}
    >
      <span className="viz-bk-ptrcol">{tags.length ? <Tags names={tags} /> : null}</span>
      <span className="viz-bk-label">{bin.label}</span>
      <div className="viz-bk-plank">
        {bin.items.map((item) => (
          <Item key={item.id} item={item} panelId={panelId} />
        ))}
      </div>
    </div>
  );
}

function Column({
  bin,
  index,
  state,
  panelId,
  height,
}: {
  bin: BucketBin;
  index: number;
  state: BucketViewState;
  panelId?: string;
  height: number;
}) {
  const tags = state.pointers.filter((p) => p.index === index);
  return (
    <div
      className="viz-bk-col"
      data-state={bin.state}
      data-bin={bin.id}
      {...elementProps(panelId, bucketBinId(bin.id))}
    >
      <div className="viz-bk-stack" style={{ minHeight: height }}>
        {bin.items.map((item, k) => (
          <Item key={item.id} item={item} panelId={panelId} stagger={k} />
        ))}
      </div>
      <span className="viz-bk-label">{bin.label}</span>
      {tags.length ? <Tags names={tags} /> : null}
    </div>
  );
}

/** VS-55: buckets are not a view that may scroll sideways; below 640px they zoom to fit, down to this. */
const BUCKET_MIN_ZOOM = 0.55;

export function BucketView({ state, panelId }: BucketViewProps) {
  const compact = useCompact();
  const columns = state.orient === 'columns';
  const total = state.bins.reduce((sum, b) => sum + b.items.length, 0);
  const cls = `viz-bk${columns ? ' viz-bk-columns' : ' viz-bk-shelves'}${compact ? ' viz-compact' : ''}`;

  if (state.bins.length === 0) {
    return (
      <div className="viz-empty viz-bk-none" data-empty="true" data-panel-kind="bucket">
        empty
      </div>
    );
  }

  if (columns) {
    const tallest = Math.max(1, ...state.bins.map((b) => b.items.length));
    const height = tallest * (compact ? 34 : 38);
    return (
      <FitToWidth compactFloor={BUCKET_MIN_ZOOM} align="center">
        <div className={cls} data-panel-kind="bucket" data-items={total}>
          {state.bins.map((bin, i) => (
            <Column key={bin.id} bin={bin} index={i} state={state} panelId={panelId} height={height} />
          ))}
        </div>
      </FitToWidth>
    );
  }

  const rows = state.bins.map((bin, i) => ({ bin, i })).reverse();
  return (
    <FitToWidth compactFloor={BUCKET_MIN_ZOOM} align="center">
      <div className={cls} data-panel-kind="bucket" data-items={total}>
        {rows.map(({ bin, i }) => (
          <Shelf key={bin.id} bin={bin} index={i} state={state} panelId={panelId} />
        ))}
        {total === 0 ? (
          <div className="viz-bk-emptynote" data-empty="true">
            empty
          </div>
        ) : null}
      </div>
    </FitToWidth>
  );
}
