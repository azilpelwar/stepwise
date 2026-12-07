/**
 * Panel view for the `need` kind: renders the universal `NeedRow` from a panel state, with the probe chip
 * addressable as `{ panel: panelId, id: NEED_PROBE_ID }` so a lookup `fly` can start from it.
 */
import { NEED_PROBE_ID, type NeedState } from '../engine/schemas/need';
import { NeedRow } from './universal/NeedRow';

export type NeedRowViewProps = {
  state: NeedState;
  panelId?: string;
};

export function NeedRowView({ state, panelId = 'need' }: NeedRowViewProps) {
  return (
    <NeedRow label={state.label} equation={state.equation} chip={state.chip} panelId={panelId} chipId={NEED_PROBE_ID} />
  );
}
