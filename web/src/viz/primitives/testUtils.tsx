/** Test helpers for the primitives: settings provider, a frame-motion wrapper and a WAAPI `animate` mock. */
import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';
import { vi } from 'vitest';
import type { Animate } from '../engine/player';
import type { Speed } from '../engine/timing';
import { DEFAULT_VIZ_SETTINGS, VizMotionContext, VizSettingsContext, resolveMotion, type VizSettings } from './motion';

export function renderWithSettings(
  ui: ReactElement,
  settings: Partial<VizSettings> = {},
): RenderResult & { rerenderWith: (ui: ReactElement) => void } {
  const value = { ...DEFAULT_VIZ_SETTINGS, ...settings };
  const wrap = (node: ReactElement) => <VizSettingsContext.Provider value={value}>{node}</VizSettingsContext.Provider>;
  const result = render(wrap(ui));
  return { ...result, rerenderWith: (node: ReactElement) => result.rerender(wrap(node)) };
}

/** Renders a primitive as if inside a stage entered with `animate`. */
export function renderInMotion(ui: ReactElement, animate: Animate = 'none', speed: Speed = 1, reducedMotion = false) {
  const motion = resolveMotion({ ...DEFAULT_VIZ_SETTINGS, speed, reducedMotion }, animate);
  const wrap = (node: ReactElement) => <VizMotionContext.Provider value={motion}>{node}</VizMotionContext.Provider>;
  const result = render(wrap(ui));
  return {
    ...result,
    rerenderIn: (node: ReactElement, a: Animate = animate) => {
      const m = resolveMotion({ ...DEFAULT_VIZ_SETTINGS, speed, reducedMotion }, a);
      result.rerender(<VizMotionContext.Provider value={m}>{node}</VizMotionContext.Provider>);
    },
  };
}

export type FakeAnimation = {
  target: Element;
  keyframes: Keyframe[];
  options: KeyframeAnimationOptions;
  cancel: ReturnType<typeof vi.fn>;
  finish: () => void;
  finished: Promise<unknown>;
};

/** jsdom has no Web Animations API: install a recording `Element.prototype.animate`. */
export function mockAnimate(): { animations: FakeAnimation[]; restore: () => void } {
  const animations: FakeAnimation[] = [];
  const proto = Element.prototype as unknown as { animate?: unknown };
  const had = Object.prototype.hasOwnProperty.call(proto, 'animate');
  const previous = proto.animate;
  proto.animate = function animate(this: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
    let resolve: (v: unknown) => void = () => {};
    const finished = new Promise((r) => {
      resolve = r;
    });
    const a: FakeAnimation = { target: this, keyframes, options, cancel: vi.fn(), finish: () => resolve(a), finished };
    animations.push(a);
    return a;
  };
  return {
    animations,
    restore: () => {
      if (had) proto.animate = previous;
      else delete proto.animate;
    },
  };
}
