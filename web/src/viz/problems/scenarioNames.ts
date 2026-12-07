/**
 * Scenario names (§8.3 `names`): per element (`string[]`) or by value (`{ "4": "Ana" }`). Absent for custom input
 * (FR-41), so every caller must read well without them (EN-10).
 */
import type { Json, Scenario } from '../engine/types';

/** Name of element `index` of input `field`, whose value is `value`; undefined when the scenario has none. */
export function nameAt(
  names: Scenario['names'] | undefined,
  field: string,
  index: number,
  value: Json,
): string | undefined {
  const entry = names?.[field];
  if (!entry) return undefined;
  if (Array.isArray(entry)) return entry[index];
  return entry[String(value)];
}

/** Names of every element of `values` (undefined where there is none). */
export function namesFor(
  names: Scenario['names'] | undefined,
  field: string,
  values: readonly Json[],
): Array<string | undefined> {
  return values.map((v, i) => nameAt(names, field, i, v));
}
