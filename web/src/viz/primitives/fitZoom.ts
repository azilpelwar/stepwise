/** Zoom that fits `natural` px into `available` px; 1 when it fits or a width is unknown. */
export function fitZoom(natural: number, available: number, floor: number): number {
  if (available <= 0 || natural <= 0 || natural <= available) return 1;
  return Math.max(floor, Math.floor((available / natural) * 1000) / 1000);
}
