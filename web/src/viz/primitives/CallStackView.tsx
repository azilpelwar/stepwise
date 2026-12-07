/**
 * CallStackView (VS-19, VS-53): call frames `fn(args)` stacked with the current call on top. The top frame is
 * highlighted (accent outline + "top" label, a non-colour cue); a frame about to return shows "→ value" one step
 * before it pops. A frame pushed on an animated step enters from above. General enough for recursion (P06, P10)
 * and depth-first search (P07, P08, P09).
 */
import type { CallFrame, CallStackViewState } from '../engine/schemas/calls';
import { MOTION_CLASS, useMountValue, useVizMotion } from './motion';
import { elementProps } from './overlay/elements';
import { StateCue } from './StateCue';
import './viz.css';
import './CallStackView.css';

export type CallStackViewProps = {
  state: CallStackViewState;
  panelId?: string;
  /** Show "depth n" under the stack. Default true. */
  showDepth?: boolean;
};

function Frame({ frame, top, panelId }: { frame: CallFrame; top: boolean; panelId?: string }) {
  const motion = useVizMotion();
  const entering = useMountValue(motion.transitions);
  return (
    <li
      className={`viz-call${entering ? ` ${MOTION_CLASS.enter}` : ''}`}
      data-state={frame.state}
      data-top={top ? 'true' : undefined}
      {...elementProps(panelId, frame.id)}
    >
      <span>
        {frame.fn}({frame.args}){frame.note ? <small>{frame.note}</small> : null}
      </span>
      {frame.returns !== undefined ? (
        <span className="viz-call-ret" data-testid="call-return">
          → {frame.returns}
        </span>
      ) : top ? (
        <span className="viz-call-top">top</span>
      ) : null}
      <StateCue state={frame.state} />
    </li>
  );
}

export function CallStackView({ state, panelId, showDepth = true }: CallStackViewProps) {
  const frames = state.frames;
  if (frames.length === 0) {
    return (
      <div className="viz-calls" data-panel-kind="calls">
        <div className="viz-empty" data-empty="true">
          empty
        </div>
      </div>
    );
  }
  const topFirst = [...frames].reverse();
  return (
    <div className="viz-calls" data-panel-kind="calls">
      <ol className="viz-calls" style={{ margin: 0, padding: 0, listStyle: 'none' }} aria-label="call stack, top first">
        {topFirst.map((f, k) => (
          <Frame key={f.id} frame={f} top={k === 0} panelId={panelId} />
        ))}
      </ol>
      {showDepth ? <span className="viz-call-depth">depth {frames.length}</span> : null}
    </div>
  );
}
