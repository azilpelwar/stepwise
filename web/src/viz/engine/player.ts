/**
 * Player reducer (SPEC §3.2 FR-24..FR-35, VS-32, VS-33, EC-10, EC-16, D-023). Pure: no timers, no DOM.
 *
 * The UI owns one `PlayerState` per stage, dispatches actions from buttons, keys, the scrubber, the autoplay timer
 * (`tick`, scheduled with `tickDelay`) and `visibilitychange`, and reads back:
 * - `animate` on every transition: `'forward-one'` (stepped forward exactly one frame, or autoplay: play `fly`/`link`
 *   and state transitions), `'plain'` (stepped back one frame: plain state transitions, no `fly`/`link`), `'none'`
 *   (jumps, scrubbing, key-moment/chapter navigation, resets, replay: render instantly and cancel running transitions).
 * - `events`: `reached-end` when the index arrives at the last frame (FR-35: the UI marks the problem viewed when
 *   this happens on the default approach).
 * Reduced motion (VS-36) is applied by the renderer through `timing.motionDuration(..., reducedMotion)`.
 */
import { isSpeed, holdDuration, type Speed, DEFAULT_SPEED } from './timing';
import type { ExplainerFrame, Frame } from './types';

export type Animate = 'forward-one' | 'plain' | 'none';

export type PlayerState = {
  frameCount: number;
  index: number;
  playing: boolean;
  speed: Speed;
  /** Navigation targets for Shift+←/→ and scrubber markers: key moments (Stage 2) or chapter starts (Stage 1). */
  markers: number[];
  /** Frames autoplay holds for 2.5× (FR-31): Stage 2 key moments; none in Stage 1. */
  holds: number[];
  /** Stage 1 has no speed menu (FR-16): speed stays 1×. */
  speedLocked: boolean;
};

export type PlayerAction =
  | { type: 'toggle' }
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'step-forward' }
  | { type: 'step-back' }
  | { type: 'jump-start' }
  | { type: 'jump-end' }
  | { type: 'prev-marker' }
  | { type: 'next-marker' }
  | { type: 'seek'; index: number }
  | { type: 'tick' }
  | { type: 'set-speed'; speed: number }
  | { type: 'set-language' }
  | { type: 'visibility'; hidden: boolean }
  | {
      /** New input, example or approach (FR-33): frame 0 (or a deep-link frame), paused unless `autoplay`. */
      type: 'load';
      frameCount: number;
      markers?: number[];
      holds?: number[];
      index?: number;
      autoplay?: boolean;
    };

export type PlayerEvent = { type: 'reached-end' };

export type Transition = { state: PlayerState; animate: Animate; events: PlayerEvent[] };

function uniqSorted(list: readonly number[], frameCount: number): number[] {
  return [...new Set(list.filter((i) => Number.isInteger(i) && i >= 0 && i < frameCount))].sort((a, b) => a - b);
}

/** FR-49: a frame value that is not an integer or < 0 → 0; past the end → last frame. */
export function clampFrame(value: unknown, frameCount: number): number {
  // Strings (deep-link `frame`) must be plain decimal digits: `1e1`, `0x5`, ` 3`, `-1` all fall back to 0.
  const n = typeof value === 'string' ? (/^\d+$/.test(value) ? Number(value) : NaN) : value;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 0) return 0;
  return Math.min(n, Math.max(0, frameCount - 1));
}

/** Frame indices with a key moment (Stage 2 markers and holds). */
export function keyMomentIndices(frames: readonly Pick<Frame, 'keyMoment'>[]): number[] {
  const out: number[] = [];
  frames.forEach((f, i) => {
    if (f.keyMoment) out.push(i);
  });
  return out;
}

/** First frame of each chapter (Stage 1 markers). */
export function chapterStartIndices(frames: readonly Pick<ExplainerFrame, 'chapter'>[]): number[] {
  const out: number[] = [];
  frames.forEach((f, i) => {
    if (i === 0 || frames[i - 1]?.chapter !== f.chapter) out.push(i);
  });
  return out;
}

export type CreatePlayerOptions = {
  frameCount: number;
  markers?: number[];
  holds?: number[];
  speed?: Speed;
  index?: number;
  speedLocked?: boolean;
};

export function createPlayer(o: CreatePlayerOptions): PlayerState {
  const frameCount = Math.max(0, Math.floor(o.frameCount));
  return {
    frameCount,
    index: clampFrame(o.index ?? 0, frameCount),
    playing: false,
    speed: o.speedLocked ? DEFAULT_SPEED : (o.speed ?? DEFAULT_SPEED),
    markers: uniqSorted(o.markers ?? [], frameCount),
    holds: uniqSorted(o.holds ?? [], frameCount),
    speedLocked: o.speedLocked ?? false,
  };
}

/** Stage 2 player for a trace: markers and holds are the key moments. */
export function playerForTrace(frames: readonly Frame[], speed: Speed = DEFAULT_SPEED, index = 0): PlayerState {
  const keys = keyMomentIndices(frames);
  return createPlayer({ frameCount: frames.length, markers: keys, holds: keys, speed, index });
}

/** Stage 1 player for an explainer: markers are chapter starts, no holds, speed fixed at 1×. */
export function playerForExplainer(frames: readonly ExplainerFrame[], index = 0): PlayerState {
  return createPlayer({ frameCount: frames.length, markers: chapterStartIndices(frames), index, speedLocked: true });
}

function lastIndex(s: PlayerState): number {
  return Math.max(0, s.frameCount - 1);
}

export function isAtEnd(s: PlayerState): boolean {
  return s.index >= lastIndex(s);
}

function moveTo(s: PlayerState, index: number, animate: Animate, playing: boolean): Transition {
  const target = Math.max(0, Math.min(lastIndex(s), index));
  const events: PlayerEvent[] = [];
  const arrivedAtEnd = target !== s.index && target === lastIndex(s) && s.frameCount > 1;
  if (arrivedAtEnd) events.push({ type: 'reached-end' });
  const stillPlaying = playing && target < lastIndex(s);
  if (target === s.index) {
    return { state: { ...s, playing: stillPlaying }, animate: 'none', events };
  }
  return { state: { ...s, index: target, playing: stillPlaying }, animate, events };
}

function same(s: PlayerState, patch: Partial<PlayerState> = {}): Transition {
  return { state: { ...s, ...patch }, animate: 'none', events: [] };
}

function startPlaying(s: PlayerState): Transition {
  if (s.frameCount <= 1) return same(s, { playing: false });
  if (isAtEnd(s)) {
    // Replay (FR-24): back to frame 0 instantly, then autoplay.
    return { state: { ...s, index: 0, playing: true }, animate: 'none', events: [] };
  }
  return same(s, { playing: true });
}

/**
 * Manual navigation pauses autoplay (prototype behaviour). Stepping forward one frame animates `fly`/`link`;
 * stepping back renders plain transitions; everything else is a jump without transitions (VS-32, VS-33).
 */
export function reducePlayer(s: PlayerState, action: PlayerAction): Transition {
  switch (action.type) {
    case 'toggle':
      return s.playing ? same(s, { playing: false }) : startPlaying(s);
    case 'play':
      return s.playing ? same(s) : startPlaying(s);
    case 'pause':
      return same(s, { playing: false });
    case 'step-forward':
      if (isAtEnd(s)) return same(s, { playing: false });
      return moveTo(s, s.index + 1, 'forward-one', false);
    case 'step-back':
      if (s.index <= 0) return same(s, { playing: false });
      return moveTo(s, s.index - 1, 'plain', false);
    case 'jump-start':
      return moveTo(s, 0, 'none', false);
    case 'jump-end':
      return moveTo(s, lastIndex(s), 'none', false);
    case 'prev-marker': {
      const prev = [...s.markers].reverse().find((m) => m < s.index);
      return prev === undefined ? same(s, { playing: false }) : moveTo(s, prev, 'none', false);
    }
    case 'next-marker': {
      const next = s.markers.find((m) => m > s.index);
      return next === undefined ? same(s, { playing: false }) : moveTo(s, next, 'none', false);
    }
    case 'seek':
      return moveTo(s, clampFrame(action.index, s.frameCount), 'none', false);
    case 'tick':
      // A stale timer after pause or at the end does nothing.
      if (!s.playing) return same(s);
      if (isAtEnd(s)) return same(s, { playing: false });
      return moveTo(s, s.index + 1, 'forward-one', true);
    case 'set-speed':
      if (s.speedLocked || !isSpeed(action.speed)) return same(s);
      return same(s, { speed: action.speed });
    case 'set-language':
      // FR-33 / EC-3: language keeps frame and play state.
      return same(s);
    case 'visibility':
      // FR-32 / EC-10: hidden pauses and stays paused; becoming visible does not resume.
      return action.hidden ? same(s, { playing: false }) : same(s);
    case 'load': {
      const next = createPlayer({
        frameCount: action.frameCount,
        markers: action.markers,
        holds: action.holds,
        speed: s.speed,
        index: action.index ?? 0,
        speedLocked: s.speedLocked,
      });
      const events: PlayerEvent[] = next.index > 0 && isAtEnd(next) ? [{ type: 'reached-end' }] : [];
      const playing = (action.autoplay ?? false) && next.frameCount > 1 && !isAtEnd(next);
      return { state: { ...next, playing }, animate: 'none', events };
    }
    default: {
      const never: never = action;
      return same(s, never);
    }
  }
}

/** Delay before the next autoplay `tick`, or null when paused or at the end. Key-moment frames hold 2.5× (FR-31). */
export function tickDelay(s: PlayerState): number | null {
  if (!s.playing || isAtEnd(s)) return null;
  return holdDuration(s.speed, s.holds.includes(s.index));
}

export type PlayerControls = {
  playLabel: 'Play' | 'Pause' | 'Replay';
  canStepBack: boolean;
  canStepForward: boolean;
  canJumpStart: boolean;
  canJumpEnd: boolean;
  canPrevMarker: boolean;
  canNextMarker: boolean;
  /** FR-30: "Step 12 of 48". */
  readout: string;
};

export function playerControls(s: PlayerState): PlayerControls {
  const atEnd = isAtEnd(s);
  return {
    playLabel: s.playing ? 'Pause' : atEnd && s.frameCount > 1 ? 'Replay' : 'Play',
    canStepBack: s.index > 0,
    canStepForward: !atEnd,
    canJumpStart: s.index > 0,
    canJumpEnd: !atEnd,
    canPrevMarker: s.markers.some((m) => m < s.index),
    canNextMarker: s.markers.some((m) => m > s.index),
    readout: s.frameCount === 0 ? 'Step 0 of 0' : `Step ${s.index + 1} of ${s.frameCount}`,
  };
}
