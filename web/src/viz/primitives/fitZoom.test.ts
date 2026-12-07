import { describe, expect, it } from 'vitest';
import { fitZoom } from './fitZoom';

describe('fitZoom (VS-55)', () => {
  it('is 1 when the panel fits or a width is unknown', () => {
    expect(fitZoom(300, 400, 0.6)).toBe(1);
    expect(fitZoom(300, 0, 0.6)).toBe(1);
    expect(fitZoom(0, 400, 0.6)).toBe(1);
  });
  it('shrinks a wider panel to fit, never below the floor', () => {
    expect(fitZoom(441, 294, 0.6)).toBe(0.666);
    expect(fitZoom(1000, 100, 0.6)).toBe(0.6);
  });
});
