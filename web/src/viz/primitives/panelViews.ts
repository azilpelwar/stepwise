/**
 * Panel kind → view component. Primitive slices add their kinds with `registerPanelView` (like the schema registry).
 */
import type { ComponentType } from 'react';
import type { PanelState } from '../engine/types';
import { ArrayView } from './ArrayView';
import { CallStackView } from './CallStackView';
import { DPTableView } from './DPTableView';
import { RecursionTreeView } from './RecursionTreeView';
import { HashMapView } from './HashMapView';
import { LinkedListView } from './LinkedListView';
import { NeedRowView } from './NeedRowView';
import { PairGridView } from './PairGridView';
import { SeriesView } from './SeriesView';
import { StackView } from './StackView';
import { StringView } from './StringView';
import { TimelineView } from './TimelineView';
import { TreeView } from './TreeView';
import { QueueView } from './QueueView';
import { GridView } from './GridView';
import { GraphView } from './GraphView';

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
registerPanelView('list', LinkedListView);
registerPanelView('calls', CallStackView);
registerPanelView('string', StringView);
registerPanelView('stack', StackView);
registerPanelView('series', SeriesView);
registerPanelView('dp', DPTableView);
registerPanelView('rtree', RecursionTreeView);
registerPanelView('tree', TreeView);
registerPanelView('queue', QueueView);
registerPanelView('timeline', TimelineView);
registerPanelView('grid', GridView);
registerPanelView('graph', GraphView);
