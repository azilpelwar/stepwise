/**
 * Locked solution card (FR-17, FR-18, AC-8): code-shaped skeleton lines (no real code in the DOM), lock icon,
 * "Solution hidden", "Show a hint" (replaced by the hint, EC-22) and "Reveal solution". Below 640px the two
 * buttons stick to the bottom of the viewport as a compact bar (CSS).
 */
import { forwardRef, type MouseEvent } from 'react';
import { Icon } from '@/components/ui';

export type LockedCardProps = {
  hint: string;
  hintShown: boolean;
  onHint: () => void;
  /** Gets the click event: its `timeStamp` is the reveal's clock (VS-35). */
  onReveal: (e: MouseEvent<HTMLButtonElement>) => void;
  busy?: boolean;
};

const SKELETON = [
  { w: '52%', m: '0' },
  { w: '70%', m: '6%' },
  { w: '58%', m: '12%' },
  { w: '40%', m: '12%' },
];

export const LockedCard = forwardRef<HTMLElement, LockedCardProps>(function LockedCard(
  { hint, hintShown, onHint, onReveal, busy },
  ref,
) {
  return (
    <section ref={ref} className="sw-card sw-lockc" aria-labelledby="sw-locked-h" data-testid="locked-card">
      <div className="sw-lock">
        <div>
          <div className="sw-lockt">
            <div className="sw-well">
              <Icon name="lock" size={18} />
            </div>
            <div>
              <h2 id="sw-locked-h" className="sw-h2">
                Solution hidden
              </h2>
              <div className="sw-muted14">Try it yourself first, then reveal the solution.</div>
            </div>
          </div>
          <div className="sw-skel" aria-hidden="true" data-testid="code-skeleton">
            {SKELETON.map((s, i) => (
              <span key={i} style={{ width: s.w, marginLeft: s.m }} />
            ))}
          </div>
        </div>
        <div className="sw-lockside">
          {hintShown ? (
            <div className="sw-hint" data-testid="hint">
              <span className="sr-only">Hint: </span>
              {hint}
            </div>
          ) : null}
          <div className="sw-lockbtns">
            {hintShown ? null : (
              <button type="button" className="sw-btn" onClick={onHint}>
                Show a hint
              </button>
            )}
            <button type="button" className="sw-btn sw-pri" onClick={onReveal} disabled={busy}>
              Reveal solution
            </button>
          </div>
        </div>
      </div>
    </section>
  );
});
