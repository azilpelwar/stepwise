/**
 * Registers the P11 panel kinds (schemas + views). Imported by this problem's `index.ts`, so the lazy problem chunk
 * brings them along; nothing shared changes. The orchestrator may move these lines into `engine/schemas/index.ts`
 * and `primitives/panelViews.ts` instead.
 */
import { describeDp, registerPanelDescriber } from '../../primitives/describe';
import { registerPanelView } from '../../primitives/panelViews';
import { asDpState, type LcsStringsState, type LcsTableState } from './schemas';
import { LcsStringsView } from './LcsStringsView';
import { LcsTableView } from './LcsTableView';

registerPanelView('lcs-strings', LcsStringsView);
registerPanelView('lcs-table', LcsTableView);

/** NFR-2: both strings with their pointers, and every drawn pairing line ("text1[0] f ↔ text2[0] f matched"). */
export function describeLcsStrings(_id: string, state: LcsStringsState): string[] {
  const word = (r: LcsStringsState['top']) => r.cells.map((c) => c.value).join('');
  const parts = [`text1 = ${JSON.stringify(word(state.top))}`, `text2 = ${JSON.stringify(word(state.bottom))}`];
  for (const p of [...state.top.pointers, ...state.bottom.pointers]) parts.push(`${p.name} = ${p.index}`);
  const verb = { found: 'matched', compare: 'compared', rejected: 'not allowed' } as const;
  for (const l of state.links) {
    parts.push(
      `text1[${l.from}] ${state.top.cells[l.from]?.value ?? ''} ↔ text2[${l.to}] ${state.bottom.cells[l.to]?.value ?? ''} ${verb[l.state]}${l.label ? ` (${l.label})` : ''}`,
    );
  }
  return parts;
}

registerPanelDescriber('lcs-strings', (id, s) => describeLcsStrings(id, s as unknown as LcsStringsState));
registerPanelDescriber('lcs-table', (id, s) => describeDp(id, asDpState(s as unknown as LcsTableState) as never));
