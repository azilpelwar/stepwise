/**
 * HashMapView (VS-11, VS-53): rows key → value (+ scenario name), a dashed "x → not found" row for a miss, and an
 * "empty" outline when there is nothing to show. Reproduces the prototype's `.map` / `.mr` rows.
 */
import { MISS_ID, type HashMapRow, type HashMapViewState } from '../engine/schemas/hashmap';
import { APPEAR_ATTR, elementProps } from './overlay/elements';
import { CellValue } from './CellValue';
import { MOTION_CLASS, useMountValue, useVizMotion } from './motion';
import { StateCue } from './StateCue';
import './viz.css';

export type HashMapViewProps = {
  state: HashMapViewState;
  panelId?: string;
  /** Show scenario names after values (P01 `seen`: "names shown"). Default true. */
  showNames?: boolean;
};

function Row({
  row,
  panelId,
  isSet,
  showNames,
}: {
  row: HashMapRow;
  panelId?: string;
  isSet: boolean;
  showNames: boolean;
}) {
  const motion = useVizMotion();
  // A new row appears when its `fly` lands (the overlay hides it until then); without a fly it fades in.
  const entering = useMountValue(motion.effects);
  const appear = row.state === 'new' ? { [APPEAR_ATTR]: '' } : {};
  return (
    <div
      className={`viz-mr${entering ? ` ${MOTION_CLASS.enter}` : ''}`}
      data-state={row.state}
      {...elementProps(panelId, String(row.key))}
      {...appear}
    >
      <span>
        <CellValue value={row.key} struck={row.state === 'rejected'} />
      </span>
      {isSet ? null : (
        <>
          <span className="viz-arrow" aria-hidden="true">
            →
          </span>
          <span>
            {row.value === undefined ? '' : <CellValue value={row.value} />}
            {showNames && row.name ? <small>{row.name}</small> : null}
          </span>
        </>
      )}
      <StateCue state={row.state} />
    </div>
  );
}

export function HashMapView({ state, panelId, showNames = true }: HashMapViewProps) {
  const isSet = state.rows.length > 0 && state.rows.every((r) => r.value === undefined);
  const hasMiss = state.miss !== undefined && state.miss !== null;
  return (
    <div className="viz-map" data-set={isSet ? 'true' : undefined} data-panel-kind="hashmap">
      {state.columns ? (
        <div className="viz-mh" aria-hidden="true">
          <span>{state.columns[0]}</span>
          {isSet ? null : (
            <>
              <span />
              <span>{state.columns[1]}</span>
            </>
          )}
        </div>
      ) : null}
      {state.rows.map((row) => (
        <Row key={String(row.key)} row={row} panelId={panelId} isSet={isSet} showNames={showNames} />
      ))}
      {hasMiss ? (
        <div
          key={`miss-${String(state.miss)}`}
          className="viz-mr viz-miss"
          data-state="miss"
          {...elementProps(panelId, MISS_ID)}
          {...{ [APPEAR_ATTR]: '' }}
        >
          {`${String(state.miss)} → not found`}
        </div>
      ) : null}
      {!hasMiss && state.rows.length === 0 ? (
        <div className="viz-empty" data-empty="true">
          empty
        </div>
      ) : null}
    </div>
  );
}
