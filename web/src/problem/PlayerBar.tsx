/**
 * Player bar (FR-24..FR-30), both stages; reproduces the prototype's `.player`. Speed menu only in Stage 2 (FR-29).
 * The "?" after the step count opens the player help (shortcuts and legend, CR-5.6).
 * Markers on the scrubber: chapters with labels (Stage 1) or key-moment diamonds (Stage 2); all clickable.
 */
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { Icon, type IconName } from '@/components/ui';
import { playerControls, type PlayerAction, type PlayerState } from '@/viz/engine/player';
import { SPEEDS, type Speed } from '@/viz/engine/timing';
import { PlayerHelpButton } from './PlayerHelp';

export type PlayerMarker = { index: number; label: string };

export type PlayerBarProps = {
  player: PlayerState;
  dispatch: (a: PlayerAction) => void;
  markers: readonly PlayerMarker[];
  /** Stage 1 shows marker labels; Stage 2 shows diamonds. */
  variant: 'chapters' | 'moments';
  /** Stage 2 only (FR-29). */
  onSpeed?: (speed: Speed) => void;
  /** Below 640px in Stage 2 the bar is fixed to the bottom of the viewport (VS-61). */
  fixed?: boolean;
};

function Btn({
  icon,
  label,
  onClick,
  disabled,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  disabled: boolean;
}) {
  return (
    <button type="button" className="sw-pb" aria-label={label} title={label} onClick={onClick} disabled={disabled}>
      <Icon name={icon} size={18} />
    </button>
  );
}

/**
 * Keeps chapter labels inside the track: a label centred on its tick that would overflow an edge is shifted back
 * by `--mk-shift` (the tick itself stays put). Re-measured when the track resizes.
 */
function useClampedLabels(track: RefObject<HTMLDivElement | null>, deps: unknown) {
  useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    const clamp = () => {
      const box = el.getBoundingClientRect();
      el.querySelectorAll<HTMLElement>('.sw-mk[data-label]').forEach((mk) => {
        mk.style.setProperty('--mk-shift', '0px');
        const r = mk.getBoundingClientRect();
        const shift = r.left < box.left ? box.left - r.left : r.right > box.right ? box.right - r.right : 0;
        mk.style.setProperty('--mk-shift', `${shift}px`);
      });
    };
    clamp();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(clamp);
    ro.observe(el);
    return () => ro.disconnect();
  }, [track, deps]);
}

export function PlayerBar({ player, dispatch, markers, variant, onSpeed, fixed = false }: PlayerBarProps) {
  const c = playerControls(player);
  const trackRef = useRef<HTMLDivElement>(null);
  useClampedLabels(
    trackRef,
    variant === 'chapters' ? markers.map((m) => `${m.index}:${m.label}`).join('|') + `/${player.frameCount}` : '',
  );
  const last = Math.max(1, player.frameCount - 1);
  const playIcon: IconName = c.playLabel === 'Pause' ? 'pause' : c.playLabel === 'Replay' ? 'replay' : 'play';
  return (
    <div className={`sw-player${fixed ? ' sw-player-fixed' : ''}`} data-testid="player">
      <div className="sw-pbtns">
        <Btn
          icon="jump-start"
          label="Jump to start"
          onClick={() => dispatch({ type: 'jump-start' })}
          disabled={!c.canJumpStart}
        />
        <Btn
          icon="prev-key"
          label={variant === 'chapters' ? 'Previous chapter' : 'Previous key moment'}
          onClick={() => dispatch({ type: 'prev-marker' })}
          disabled={!c.canPrevMarker}
        />
        <Btn
          icon="step-back"
          label="Step back"
          onClick={() => dispatch({ type: 'step-back' })}
          disabled={!c.canStepBack}
        />
        <button
          type="button"
          className="sw-pb sw-play"
          onClick={() => dispatch({ type: 'toggle' })}
          disabled={player.frameCount <= 1}
          data-testid="play"
        >
          <Icon name={playIcon} size={18} />
          <span>{c.playLabel}</span>
        </button>
        <Btn
          icon="step-forward"
          label="Step forward"
          onClick={() => dispatch({ type: 'step-forward' })}
          disabled={!c.canStepForward}
        />
        <Btn
          icon="next-key"
          label={variant === 'chapters' ? 'Next chapter' : 'Next key moment'}
          onClick={() => dispatch({ type: 'next-marker' })}
          disabled={!c.canNextMarker}
        />
        <Btn
          icon="jump-end"
          label="Jump to end"
          onClick={() => dispatch({ type: 'jump-end' })}
          disabled={!c.canJumpEnd}
        />
        {onSpeed ? (
          <select
            className="sw-speed"
            aria-label="Speed"
            value={String(player.speed)}
            onChange={(e) => onSpeed(Number(e.target.value) as Speed)}
          >
            {SPEEDS.map((s) => (
              <option key={s} value={String(s)}>
                {s}×
              </option>
            ))}
          </select>
        ) : null}
        <span className="sw-read">
          <span data-testid="readout">{c.readout}</span>
          <PlayerHelpButton />
        </span>
      </div>
      <div className="sw-track" ref={trackRef}>
        <input
          type="range"
          min={0}
          max={Math.max(0, player.frameCount - 1)}
          step={1}
          value={player.index}
          aria-label="Timeline"
          aria-valuetext={c.readout}
          onChange={(e) => dispatch({ type: 'seek', index: Number(e.target.value) })}
        />
        {markers.map((m) => {
          const f = m.index / last;
          return (
            <button
              key={m.index}
              type="button"
              className={`sw-mk${variant === 'moments' ? ' sw-mk-d' : ''}`}
              data-label={variant === 'chapters' ? '' : undefined}
              style={{ left: `calc(${f * 100}% + ${(0.5 - f) * 16}px)` }}
              title={m.label}
              aria-label={`Jump to ${m.label}`}
              onClick={() => dispatch({ type: 'seek', index: m.index })}
            >
              {variant === 'chapters' ? m.label : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
