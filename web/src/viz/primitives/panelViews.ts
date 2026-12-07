/**
 * Panel kind → view component. Primitive slices add their kinds with `registerPanelView` (like the schema registry).
 */
import type { ComponentType } from 'react';
import type { PanelState } from '../engine/types';
import { ArrayView } from './ArrayView';
import { HashMapView } from './HashMapView';
import { NeedRowView } from './NeedRowView';
import { PairGridView } from './PairGridView';

/** Props every panel view receives from `VizStage`; `options` are the slot's per-kind extras (e.g. `tall`). */
export type PanelViewProps = { state: PanelState; panelId: string } & Record<string, unknown>;

const views = new Map<string, ComponentType<PanelViewProps>>();

export function registerPanelView(kind: string, view: ComponentType<never>): void {
  views.set(kind, view as unknown as ComponentType<PanelViewProps>);
}

export function panelView(kind: string): ComponentType<PanelViewProps> | undefined {
  return views.get(kind);
}

registerPanelView('array', ArrayView);
registerPanelView('hashmap', HashMapView);
registerPanelView('pairgrid', PairGridView);
registerPanelView('need', NeedRowView);
