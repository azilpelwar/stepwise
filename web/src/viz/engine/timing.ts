/**
 * Playback and motion timing (SPEC §6.3, FR-29, FR-31, VS-30, VS-31, VS-36, D-023).
 * One factor per speed scales both the autoplay frame interval and every motion duration.
 */

export const SPEEDS = [0.5, 1, 2, 4] as const;
export type Speed = (typeof SPEEDS)[number];
export const DEFAULT_SPEED: Speed = 1;

/** D-023: 0.5× → ×1.6, 1× → ×1, 2× → ×0.5, 4× → ×0.25. */
export const SPEED_FACTOR: Record<Speed, number> = { 0.5: 1.6, 1: 1, 2: 0.5, 4: 0.25 };

/** FR-29: 1× = 900 ms per frame. */
export const BASE_FRAME_MS = 900;
/**
 * Stage 1 explainer pace (D-047). Each frame stays up long enough to read its narration: a fixed lead time plus a
 * per-word reading time, never less than the minimum. Explainer motions run at the 0.5× durations.
 */
export const EXPLAINER_MIN_MS = 2400;
export const EXPLAINER_LEAD_MS = 1200;
export const EXPLAINER_MS_PER_WORD = 220;
export const EXPLAINER_MOTION_SPEED: Speed = 0.5;

/** How long Stage 1 autoplay stays on an explainer frame with this narration. */
export function explainerHoldMs(narration: string): number {
  const words = narration.trim() ? narration.trim().split(/\s+/).length : 0;
  return Math.max(EXPLAINER_MIN_MS, EXPLAINER_LEAD_MS + words * EXPLAINER_MS_PER_WORD);
}

/** FR-31: autoplay holds a key-moment frame for 2.5× the frame duration. */
export const KEY_MOMENT_HOLD = 2.5;
/** VS-30: one easing everywhere; no bounce or overshoot. */
export const EASING = 'cubic-bezier(0.2, 0, 0, 1)';

export type MotionName =
  'enter' | 'exit' | 'move' | 'swap' | 'connect' | 'emphasize' | 'value' | 'rise' | 'fly' | 'link' | 'fold' | 'fill';

/** 1× durations in ms from the §6.3 table. `fly` is 380–420 ms in the spec: 400 is used. `link` includes its delay. */
export const MOTION_MS: Record<MotionName, number> = {
  enter: 250,
  exit: 200,
  move: 250,
  swap: 350,
  connect: 300,
  emphasize: 200,
  value: 200,
  rise: 350,
  fly: 400,
  link: 700,
  fold: 300,
  fill: 250,
};

/** `link` waits for the `fly` to land, then draws: delay + draw = 700 ms at 1×. */
export const LINK_DELAY_MS = 400;
/** `stagger`: +40 ms per element, total offset ≤ 400 ms at 1×. */
export const STAGGER_STEP_MS = 40;
export const STAGGER_MAX_MS = 400;

export function isSpeed(value: unknown): value is Speed {
  return typeof value === 'number' && (SPEEDS as readonly number[]).includes(value);
}

/** Parses a stored speed (`stepwise.speed`, FR-34); anything unknown → 1×. */
export function parseSpeed(value: unknown): Speed {
  const n = typeof value === 'string' ? Number(value) : value;
  return isSpeed(n) ? n : DEFAULT_SPEED;
}

export function speedFactor(speed: Speed): number {
  return SPEED_FACTOR[speed];
}

/** Autoplay interval between frames. */
export function frameInterval(speed: Speed): number {
  return BASE_FRAME_MS * SPEED_FACTOR[speed];
}

/** How long autoplay stays on a frame before the next tick. */
export function holdDuration(speed: Speed, isKeyMoment: boolean): number {
  return frameInterval(speed) * (isKeyMoment ? KEY_MOMENT_HOLD : 1);
}

/** Duration of one motion at a speed; 0 when reduced motion is on (VS-36). */
export function motionDuration(name: MotionName, speed: Speed, reducedMotion = false): number {
  return reducedMotion ? 0 : MOTION_MS[name] * SPEED_FACTOR[speed];
}

export function linkDelay(speed: Speed, reducedMotion = false): number {
  return reducedMotion ? 0 : LINK_DELAY_MS * SPEED_FACTOR[speed];
}

/** Start offset of the i-th element of a staggered entrance (0-based). */
export function staggerDelay(index: number, speed: Speed, reducedMotion = false): number {
  if (reducedMotion) return 0;
  return Math.min(Math.max(0, index) * STAGGER_STEP_MS, STAGGER_MAX_MS) * SPEED_FACTOR[speed];
}
