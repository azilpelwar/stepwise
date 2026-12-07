/**
 * Zoom factor that fits a `natural` px wide table into `available` px (1 when it fits or when unknown). Desktop may
 * shrink to 0.6 (VS-55: a 9 × 9 table fits 1024px). Phones shrink to at most 0.7 so the digits stay legible; a table
 * still wider than that scrolls inside its panel (VS-55 allows it under 640px).
 */
export function fitZoom(natural: number, available: number, compact: boolean): number {
  if (available <= 0 || natural <= available) return 1;
  return Math.max(compact ? 0.7 : 0.6, Math.floor((available / natural) * 1000) / 1000);
}
