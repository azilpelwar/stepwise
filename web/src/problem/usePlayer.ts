/**
 * React glue for the pure player reducer (engine/player.ts): one instance per stage. Owns the autoplay timer
 * (`tickDelay`, FR-31), pauses on a hidden tab (FR-32, EC-10), and reloads when `loadKey` changes (new example,
 * input or approach, FR-33) — synchronously during render, so a new trace never renders with a stale index.
 */
import { useCallback, useEffect, useState } from 'react';
import {
  createPlayer,
  reducePlayer,
  tickDelay,
  type Animate,
  type PlayerAction,
  type PlayerState,
} from '@/viz/engine/player';
import type { Speed } from '@/viz/engine/timing';

export type PlayerLoad = {
  /** Changes whenever the frames change (example, input, approach) or a reload is wanted (nonce). */
  key: string;
  frameCount: number;
  markers: number[];
  holds: number[];
  /** Start frame (deep link, Hide solution → last explainer frame). */
  index?: number;
  autoplay?: boolean;
  /** Per-frame autoplay hold in ms (Stage 1 explainer, D-047); replaces the speed-based hold when set. */
  frameMs?: readonly number[];
};

type Internal = { key: string; player: PlayerState; animate: Animate; seq: number };

function loaded(prev: PlayerState | null, load: PlayerLoad, speed: Speed, speedLocked: boolean): PlayerState {
  const base = prev ?? createPlayer({ frameCount: load.frameCount, speed, speedLocked });
  return reducePlayer(base, {
    type: 'load',
    frameCount: load.frameCount,
    markers: load.markers,
    holds: load.holds,
    index: load.index,
    autoplay: load.autoplay,
  }).state;
}

export function usePlayer(load: PlayerLoad, opts: { speed: Speed; speedLocked?: boolean }) {
  const speedLocked = opts.speedLocked ?? false;
  const [st, setSt] = useState<Internal>(() => ({
    key: load.key,
    player: loaded(null, load, opts.speed, speedLocked),
    animate: 'none',
    seq: 0,
  }));
  let current = st;
  if (st.key !== load.key) {
    current = {
      key: load.key,
      player: loaded(st.player, load, st.player.speed, speedLocked),
      animate: 'none',
      seq: st.seq + 1,
    };
    setSt(current);
  }

  const dispatch = useCallback((action: PlayerAction) => {
    setSt((prev) => {
      const t = reducePlayer(prev.player, action);
      if (t.state === prev.player && t.animate === 'none') return prev;
      return { ...prev, player: t.state, animate: t.animate, seq: prev.seq + 1 };
    });
  }, []);

  // Autoplay timer: one pending tick at a time; any state change reschedules.
  const baseDelay = tickDelay(current.player);
  const delay = baseDelay === null ? null : (load.frameMs?.[current.player.index] ?? baseDelay);
  useEffect(() => {
    if (delay === null) return;
    const id = window.setTimeout(() => dispatch({ type: 'tick' }), delay);
    return () => window.clearTimeout(id);
  }, [delay, current.seq, dispatch]);

  useEffect(() => {
    const onVis = () => dispatch({ type: 'visibility', hidden: document.hidden });
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [dispatch]);

  return { player: current.player, animate: current.animate, seq: current.seq, dispatch };
}

export type PlayerHandle = ReturnType<typeof usePlayer>;
