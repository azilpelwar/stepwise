/**
 * Panel schema registry (SPEC §7.2, EN-11, EN-25).
 *
 * Each primitive owner adds `schemas/<kind>.ts` that calls `registerPanelSchema(kind, schema, options)`; the
 * orchestrator imports it from `schemas/index.ts`. The engine checks (`checks.ts`) then validate every panel of
 * every frame with `validatePanel`, and resolve effect targets (EN-7) with `panelElementIds`.
 */
import type { z } from 'zod';
import type { PanelState } from '../types';

export type PanelSchemaOptions = {
  /**
   * Ids of the elements an `ElementRef` / `fold` may address (array: index, map: key, tree/graph: node id,
   * grid/table: `r,c`). Defaults to `defaultElementIds`.
   */
  elementIds?: (state: PanelState) => Iterable<string>;
  /** true when the kind represents a problem's input or output and may appear in the explainer (FR-15, EN-8). */
  explainer?: boolean;
};

type Entry = { kind: string; schema: z.ZodType; options: PanelSchemaOptions };

const registry = new Map<string, Entry>();

/** Registers (or replaces, e.g. on hot reload) the schema of one panel kind. */
export function registerPanelSchema(kind: string, schema: z.ZodType, options: PanelSchemaOptions = {}): void {
  if (!/^[a-z][a-z0-9-]*$/.test(kind)) throw new Error(`Invalid panel kind "${kind}"`);
  registry.set(kind, { kind, schema, options });
}

export function hasPanelSchema(kind: string): boolean {
  return registry.has(kind);
}

export function registeredPanelKinds(): string[] {
  return [...registry.keys()].sort();
}

export function isExplainerKind(kind: string): boolean {
  return registry.get(kind)?.options.explainer === true;
}

export type PanelValidation = { ok: true; kind: string } | { ok: false; kind?: string; errors: string[] };

/** Validates one panel state against its kind's schema. Unknown or missing kinds are errors. */
export function validatePanel(state: unknown): PanelValidation {
  if (typeof state !== 'object' || state === null || Array.isArray(state)) {
    return { ok: false, errors: ['panel state must be an object'] };
  }
  const kind = (state as { kind?: unknown }).kind;
  if (typeof kind !== 'string') return { ok: false, errors: ['panel state has no string "kind"'] };
  const entry = registry.get(kind);
  if (!entry) return { ok: false, kind, errors: [`no schema registered for panel kind "${kind}"`] };
  const parsed = entry.schema.safeParse(state);
  if (parsed.success) return { ok: true, kind };
  const errors = parsed.error.issues.map((issue) => {
    const path = issue.path.map(String).join('.');
    return path ? `${path}: ${issue.message}` : issue.message;
  });
  return { ok: false, kind, errors };
}

const LIST_KEYS = ['cells', 'rows', 'nodes', 'items', 'frames', 'points', 'bars', 'intervals', 'chars'] as const;

/**
 * Default element ids: for each known list field, an item's `id` or `key` if present, else its index; a 2-D list
 * (`cells: [][]`) gives `r,c`. Primitives with other layouts pass their own `elementIds`.
 */
export function defaultElementIds(state: PanelState): Set<string> {
  const ids = new Set<string>();
  for (const key of LIST_KEYS) {
    const list = state[key];
    if (!Array.isArray(list)) continue;
    list.forEach((item: unknown, i) => {
      if (Array.isArray(item)) {
        item.forEach((_, c) => ids.add(`${i},${c}`));
        return;
      }
      if (item && typeof item === 'object') {
        const o = item as { id?: unknown; key?: unknown };
        if (typeof o.id === 'string' || typeof o.id === 'number') ids.add(String(o.id));
        else if (typeof o.key === 'string' || typeof o.key === 'number') ids.add(String(o.key));
        else ids.add(String(i));
        return;
      }
      ids.add(String(i));
    });
  }
  return ids;
}

/** Element ids of a panel, via the kind's `elementIds` or the default. */
export function panelElementIds(state: PanelState): Set<string> {
  const custom = registry.get(state.kind)?.options.elementIds;
  return custom ? new Set([...custom(state)].map(String)) : defaultElementIds(state);
}
