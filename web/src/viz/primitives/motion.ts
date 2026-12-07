/**
 * Motion vocabulary for the visualization (SPEC §6.3, VS-30–VS-36, D-023).
 *
 * Durations come from `engine/timing.ts`, scaled by the speed factor; reduced motion makes every duration 0. The
 * keyframes and transitions themselves live in `viz.css` and read `--viz-k` (the speed factor) set by `VizStage`,
 * exactly as the prototype's `--k`. Components read settings from `VizSettingsContext` (page-wide) and the current
 * transition mode from `VizMotionContext` (per rendered frame).
 */
import { createContext, useContext, useState, useSyncExternalStore } from 'react';
import type { Animate } from '../engine/player';
import {
  EASING,
  MOTION_MS,
  motionDuration,
  speedFactor,
  staggerDelay,
  type MotionName,
  type Speed,
} from '../engine/timing';

export { EASING };

export type VizTheme = 'light' | 'dark';

export type VizSettings = {
  speed: Speed;
  reducedMotion: boolean;
  theme: VizTheme;
};

export const DEFAULT_VIZ_SETTINGS: VizSettings = { speed: 1, reducedMotion: false, theme: 'light' };

/** Page-wide visualization settings: speed (Stage 2 menu, Stage 1 fixed at 1×), reduced motion, theme. */
export const VizSettingsContext = createContext<VizSettings>(DEFAULT_VIZ_SETTINGS);

export function useVizSettings(): VizSettings {
  return useContext(VizSettingsContext);
}

export type VizMotion = {
  /** How the current frame was entered (player `Transition.animate`). */
  animate: Animate;
  /** true when state transitions run (not a jump, not reduced motion). */
  transitions: boolean;
  /** true when `fly` / `link` / `fold` / `fill` / `enter` play: forward by one frame, motion allowed (VS-32). */
  effects: boolean;
  /** Speed factor (D-023): multiply 1× durations by it. */
  factor: number;
  reducedMotion: boolean;
  speed: Speed;
};

export function resolveMotion(settings: VizSettings, animate: Animate): VizMotion {
  const moving = !settings.reducedMotion && animate !== 'none';
  return {
    animate,
    transitions: moving,
    effects: moving && animate === 'forward-one',
    factor: speedFactor(settings.speed),
    reducedMotion: settings.reducedMotion,
    speed: settings.speed,
  };
}

/** Per-frame motion, provided by `VizStage`. Outside a stage everything renders without motion. */
export const VizMotionContext = createContext<VizMotion>(resolveMotion(DEFAULT_VIZ_SETTINGS, 'none'));

export function useVizMotion(): VizMotion {
  return useContext(VizMotionContext);
}

/** Duration of a motion for the current settings (0 under reduced motion, VS-36). */
export function durationFor(name: MotionName, m: Pick<VizMotion, 'speed' | 'reducedMotion'>): number {
  return motionDuration(name, m.speed, m.reducedMotion);
}

/** CSS `transition` value for properties changing on a state change (VS-34: transform/opacity plus colour). */
export function transitionFor(name: MotionName, m: VizMotion, properties: readonly string[]): string {
  if (!m.transitions) return 'none';
  const ms = durationFor(name, m);
  return properties.map((p) => `${p} ${ms}ms ${EASING}`).join(', ');
}

/**
 * Class names of the motion keyframes in `viz.css`. Each reads `--viz-k` and, for `stagger`, `--viz-delay`.
 * `enter` fade + rise 8px · `exit` fade + fall 8px · `rise` 16px · `fill` scale from 60% · `value` slide in ·
 * `connect` stroke draws · `emphasize` outline + fill fade · `move`/`swap` are transform transitions.
 */
export const MOTION_CLASS = {
  enter: 'viz-m-enter',
  exit: 'viz-m-exit',
  rise: 'viz-m-rise',
  fill: 'viz-m-fill',
  value: 'viz-m-value',
  connect: 'viz-m-connect',
  emphasize: 'viz-m-emphasize',
} as const;

/** Inline style for a staggered `enter` of the i-th element (40 ms per element, ≤ 400 ms, scaled). */
export function staggerStyle(index: number, m: VizMotion): { ['--viz-delay']: string } {
  return { '--viz-delay': `${staggerDelay(index, m.speed, m.reducedMotion)}ms` };
}

export { MOTION_MS };

/** VS-51: below 640px cells are 38px and values 15px. */
export const COMPACT_QUERY = '(max-width: 639.98px)';

function subscribeCompact(cb: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  const mq = window.matchMedia(COMPACT_QUERY);
  mq.addEventListener('change', cb);
  window.addEventListener('resize', cb);
  return () => {
    mq.removeEventListener('change', cb);
    window.removeEventListener('resize', cb);
  };
}

function readCompact(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(COMPACT_QUERY).matches;
}

/** true below 640px; re-renders on resize/rotate (EC-5). */
export function useCompact(): boolean {
  return useSyncExternalStore(subscribeCompact, readCompact, () => false);
}

/** Cell geometry (VS-51) from the prototype: 52px cells with 10px gaps; 38px / 6px below 640px. */
export function cellGeometry(compact: boolean): { C: number; G: number } {
  return compact ? { C: 38, G: 6 } : { C: 52, G: 10 };
}

/**
 * Captures a value at mount. Used to add a mount animation class only when the element appeared during an animated
 * step: later renders (jumps, reduced motion) never restart it.
 */
export function useMountValue<T>(value: T): T {
  const [atMount] = useState(value);
  return atMount;
}
