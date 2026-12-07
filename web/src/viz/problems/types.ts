/**
 * The problem module contract (SPEC §7, §8.4, D-006, D-007). Every `web/src/viz/problems/<slug>/index.ts` default-
 * exports one `ProblemModule`; `problems/index.ts` lazy-loads it by slug so each problem is its own chunk (NFR-1).
 *
 * Everything here is plain data or pure functions (no React): the page turns layouts into `VizStage` rows and maps
 * layout pieces (`target-badge`, `goal`, `result`, `counter`) to the universal components.
 */
import type {
  Explainer,
  ExplainerFrame,
  InputsModule,
  Json,
  ProblemInput,
  Reference,
  Scenario,
  Tracer,
} from '../engine/types';

/** A title part: plain text (rendered small uppercase) or a code-like name that keeps its case (VS-50). */
export type TitlePart = string | { code: string };

/**
 * Universal pieces a layout slot can place (VS-27):
 * - `target-badge`: the badge with `badge.label` and the value of input `badge.input` (Stage 2), or the
 *   explainer frame's `badge` (Stage 1; hidden while the frame has none).
 * - `goal`: the explainer goal line (`ProblemExplainerFrame.goal`).
 * - `result`: the explainer output card (`output`) or the Stage 2 result card (`result`), with `resultDetails`.
 * - `counter`: the operation counter (`Frame.counter`) and, on the last frame, the comparison bars (`Frame.compare`).
 */
export type LayoutPiece = 'goal' | 'result' | 'counter';

export type LayoutSlot = {
  /** Panel id in `Frame.panels`; omit for a slot that only holds pieces (the counter column). */
  panel?: string;
  title?: readonly TitlePart[];
  /** Right side of the title row. */
  badge?: { label: string; input: string };
  /** Pieces under the panel, or alone when there is no panel. */
  below?: readonly LayoutPiece[];
  /** Extra props for the panel view, e.g. ArrayView `tall`, HashMapView `showNames`. */
  options?: Record<string, Json>;
};

/** One full-width slot, or slots side by side with hairlines (`template` = CSS grid columns, prototype 3fr 2fr). */
export type LayoutRow = LayoutSlot | { columns: readonly LayoutSlot[]; template?: string };

/** Rows top to bottom; the first row's panel is the lead panel (EN-9). */
export type ProblemLayout = readonly LayoutRow[];

/** Explainer frame with presentation hints the engine type does not carry. */
export type ProblemExplainerFrame = ExplainerFrame & {
  /** Goal line under the lead panel ("? + ? = 13"); empty or absent hides the text but keeps its place. */
  goal?: string;
  /** Stagger the lead panel's cells in on this frame (`enter`, `stagger`). */
  enter?: boolean;
};

export type ProblemExplainer = (example: Parameters<Explainer>[0]) => ProblemExplainerFrame[];

export type ApproachModule = {
  /** `trace(input, { names })`: pure and deterministic (EN-6). */
  trace: Tracer;
  /** Panel id → kind (EN-2, EN-26). */
  panelKinds: Record<string, string>;
  /** Motions of the signature (fly, link, fold, fill, …) (EN-26, VS-41). */
  effectKinds: readonly string[];
  /** What `Frame.counter` measures, fixed for every frame (VS-27, VS-41). */
  counterLabel: string;
  layout: ProblemLayout;
};

/** Custom-input limits per field (§9 "Limits", §7.5 editors). */
export type FieldLimits = {
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  /** Allowed characters for `string` inputs. */
  chars?: string;
};

export type ProblemInputs = InputsModule & {
  limits: Record<string, FieldLimits>;
  /** Required for problems: custom input is checked with the exact §9 messages (EN-21). */
  validate: NonNullable<InputsModule['validate']>;
};

export type ProblemModule = {
  slug: string;
  explainer: ProblemExplainer;
  explainerLayout: ProblemLayout;
  /** Keyed by approach key, as in meta.json. */
  approaches: Record<string, ApproachModule>;
  inputs: ProblemInputs;
  reference: Reference;
  /** Panel id shared by the explainer and every approach so the reveal carries it over (EN-9). */
  leadPanel: string;
  /**
   * Approach keys that do not show the lead panel (EN-9 exception), e.g. Climbing Stairs' call-tree approaches,
   * which lead with the tree; the reveal then has no panel to carry over for them.
   */
  leadPanelExempt?: readonly string[];
  /** The answer may come in any order (tests.json `anyOrder`, EN-3). */
  orderInsensitive: boolean;
  /** Lines beside a result value in the output / result card, e.g. "index 1 → 8 · Notebook". */
  resultDetails: (input: ProblemInput, result: Json, names?: Scenario['names']) => string[];
};
