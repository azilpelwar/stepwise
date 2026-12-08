// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  BASE_FRAME_MS,
  EASING,
  EXPLAINER_MIN_MS,
  explainerHoldMs,
  KEY_MOMENT_HOLD,
  MOTION_MS,
  frameInterval,
  holdDuration,
  isSpeed,
  linkDelay,
  motionDuration,
  parseSpeed,
  staggerDelay,
} from './timing';

describe('frame interval (FR-29, D-023)', () => {
  it('is 900 ms at 1×', () => {
    expect(BASE_FRAME_MS).toBe(900);
    expect(frameInterval(1)).toBe(900);
  });

  it('scales ×1.6 / ×0.5 / ×0.25 at 0.5× / 2× / 4×', () => {
    expect(frameInterval(0.5)).toBe(1440);
    expect(frameInterval(2)).toBe(450);
    expect(frameInterval(4)).toBe(225);
  });

  it('holds a key moment for 2.5× the frame duration (FR-31)', () => {
    expect(KEY_MOMENT_HOLD).toBe(2.5);
    expect(holdDuration(1, true)).toBe(2250);
    expect(holdDuration(2, true)).toBe(1125);
    expect(holdDuration(0.5, false)).toBe(1440);
  });
});

describe('motion durations (§6.3, VS-31)', () => {
  it('has the 1× table values', () => {
    expect(MOTION_MS).toMatchObject({
      enter: 250,
      exit: 200,
      move: 250,
      swap: 350,
      connect: 300,
      emphasize: 200,
      value: 200,
      rise: 350,
      link: 700,
      fold: 300,
      fill: 250,
    });
    expect(MOTION_MS.fly).toBeGreaterThanOrEqual(380);
    expect(MOTION_MS.fly).toBeLessThanOrEqual(420);
  });

  it('scales with speed', () => {
    expect(motionDuration('swap', 1)).toBe(350);
    expect(motionDuration('swap', 2)).toBe(175);
    expect(motionDuration('swap', 4)).toBe(87.5);
    expect(motionDuration('enter', 0.5)).toBe(400);
  });

  it('is instant with reduced motion (VS-36)', () => {
    expect(motionDuration('fly', 1, true)).toBe(0);
    expect(linkDelay(1, true)).toBe(0);
    expect(staggerDelay(3, 1, true)).toBe(0);
  });

  it('link delay plus draw fits in the 700 ms link duration', () => {
    expect(linkDelay(1)).toBeLessThan(MOTION_MS.link);
    expect(linkDelay(2)).toBe(200);
  });

  it('staggers 40 ms per element, capped at 400 ms', () => {
    expect(staggerDelay(0, 1)).toBe(0);
    expect(staggerDelay(3, 1)).toBe(120);
    expect(staggerDelay(50, 1)).toBe(400);
    expect(staggerDelay(50, 2)).toBe(200);
  });

  it('uses the single easing curve (VS-30)', () => {
    expect(EASING).toBe('cubic-bezier(0.2, 0, 0, 1)');
  });
});

describe('speed parsing (FR-34)', () => {
  it('accepts the four speeds and falls back to 1×', () => {
    expect(parseSpeed('2')).toBe(2);
    expect(parseSpeed(0.5)).toBe(0.5);
    expect(parseSpeed('3')).toBe(1);
    expect(parseSpeed(null)).toBe(1);
    expect(parseSpeed('fast')).toBe(1);
    expect(isSpeed(4)).toBe(true);
    expect(isSpeed(8)).toBe(false);
  });
});

describe('Stage 1 explainer pace (D-047)', () => {
  it('holds short narrations for the minimum, slower than a 1× Stage 2 frame', () => {
    expect(explainerHoldMs('')).toBe(EXPLAINER_MIN_MS);
    expect(explainerHoldMs('Return [0, 1].')).toBe(EXPLAINER_MIN_MS);
    expect(EXPLAINER_MIN_MS).toBeGreaterThan(BASE_FRAME_MS * 2);
  });

  it('adds reading time per word for longer narrations', () => {
    const ten = 'one two three four five six seven eight nine ten';
    const twenty = `${ten} ${ten}`;
    expect(explainerHoldMs(ten)).toBe(1200 + 10 * 220);
    expect(explainerHoldMs(twenty)).toBe(1200 + 20 * 220);
    expect(explainerHoldMs(`  ${ten}  `)).toBe(explainerHoldMs(ten));
  });
});
