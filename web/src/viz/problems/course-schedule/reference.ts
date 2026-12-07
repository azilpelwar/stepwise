/**
 * Independent Course Schedule reference (EN-22): a reachability matrix closed with Floyd–Warshall; the courses can
 * all be finished exactly when no course can reach itself. Shares no code with the tracers or the model.
 */
import type { Reference } from '../../engine/types';

export const referenceCourses: Reference = (input) => {
  const n = typeof input.numCourses === 'number' ? input.numCourses : 0;
  const pairs = (Array.isArray(input.prerequisites) ? input.prerequisites : []) as number[][];
  const reach: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  for (const [a, b] of pairs) {
    if (a === undefined || b === undefined) continue;
    const row = reach[b];
    if (row) row[a] = true;
  }
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      if (!reach[i]?.[k]) continue;
      for (let j = 0; j < n; j++) if (reach[k]?.[j]) (reach[i] as boolean[])[j] = true;
    }
  }
  for (let i = 0; i < n; i++) if (reach[i]?.[i]) return false;
  return true;
};
