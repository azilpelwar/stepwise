/** Visualization primitives (SPEC §6). Importing this also registers the core panel schemas. */
import '../engine/schemas';

export { ArrayView, type ArrayViewProps } from './ArrayView';
export { arcPath, boundLabel, pointerLevels } from './arrayGeometry';
export { CellValue } from './CellValue';
export { HashMapView, type HashMapViewProps } from './HashMapView';
export { PairGridView, type PairGridViewProps } from './PairGridView';
export { NeedRowView, type NeedRowViewProps } from './NeedRowView';
export { StateCue } from './StateCue';
export { VizStage, Code, type PanelSlot, type VizRow, type VizStageProps } from './VizStage';
export { describeFrame } from './describe';
export { EffectOverlay, type EffectOverlayProps } from './overlay/EffectOverlay';
export { elementProps, findElement, ELEMENT_ATTR, PANEL_ATTR } from './overlay/elements';
export { registerPanelView, panelView, type PanelViewProps } from './panelViews';
export {
  VizSettingsContext,
  VizMotionContext,
  DEFAULT_VIZ_SETTINGS,
  resolveMotion,
  useVizSettings,
  useVizMotion,
  useCompact,
  type VizSettings,
  type VizMotion,
  type VizTheme,
} from './motion';
export { formatValue, isEmptyResult, truncateValue, pairsCheckedLabel, comparisonLabel, changedNames } from './format';
export { linkGeometry } from './overlay/geometry';
export * from './universal';
