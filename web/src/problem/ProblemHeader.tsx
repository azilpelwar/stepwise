/**
 * Header band (FR-7): "1. Two Sum" (h1), difficulty, pattern chip, approach selector (Stage 2, 2+ approaches),
 * bookmark (FR-50), Copy link (FR-49, EC-15), Open on LeetCode. Two rows: the title with its chips, then the stage
 * indicator on the left and the actions on the right (they wrap under the stages on narrow screens; on phones the
 * three buttons show their icons, with the text kept for screen readers). Same surface and width as `PageShell`'s band.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import type { Difficulty } from '@/api/types';
import { Icon } from '@/components/ui';
import { COPY_FALLBACK } from './clipboard';

const DIFFICULTY: Record<Difficulty, { label: string }> = {
  easy: { label: 'Easy' },
  medium: { label: 'Medium' },
  hard: { label: 'Hard' },
};

export type ProblemHeaderProps = {
  lcNumber: number;
  title: string;
  difficulty: Difficulty;
  patternName: string;
  leetcodeUrl: string;
  bookmarked: boolean;
  onBookmark: () => void;
  onCopyLink: () => void;
  copyState: 'idle' | 'copied' | 'fallback';
  /** The URL shown selected when the clipboard is unavailable (EC-15). */
  fallbackUrl: string | null;
  stage: 1 | 2;
  revealed: boolean;
  onStage: (stage: 1 | 2) => void;
  approachSelector?: ReactNode;
};

export function ProblemHeader(p: ProblemHeaderProps) {
  const d = DIFFICULTY[p.difficulty];
  const fallbackRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (p.copyState === 'fallback') {
      fallbackRef.current?.focus();
      fallbackRef.current?.select();
    }
  }, [p.copyState, p.fallbackUrl]);
  return (
    <div className="border-b border-ds-border bg-ds-card">
      <div className="sw-wrap sw-band">
        <div className="sw-h1row">
          <h1 className="sw-h1">
            <small>{p.lcNumber}.</small>
            {p.title}
          </h1>
          <div className="sw-meta">
            <span className="sw-dot" data-tone={p.difficulty}>
              {d.label}
            </span>
            <span className="sw-chip">{p.patternName}</span>
          </div>
        </div>
        <div className="sw-subrow">
          <nav className="sw-stages" aria-label="Stages">
            <button
              type="button"
              className="sw-stg"
              data-on={p.stage === 1 ? 'true' : undefined}
              aria-current={p.stage === 1 ? 'step' : undefined}
              onClick={() => p.onStage(1)}
            >
              <span className="sw-n">1</span>Understand the problem
            </button>
            <span className="sw-arrow" aria-hidden="true">
              →
            </span>
            <button
              type="button"
              className="sw-stg"
              data-on={p.stage === 2 ? 'true' : undefined}
              aria-current={p.stage === 2 ? 'step' : undefined}
              disabled={!p.revealed}
              onClick={() => p.onStage(2)}
            >
              <span className="sw-n">2</span>Solution
              {!p.revealed ? (
                <span className="sw-lk">
                  <Icon name="lock" size={13} />
                  Hidden
                </span>
              ) : null}
            </button>
          </nav>
          <div className="sw-actions">
            {p.approachSelector}
            <div className="sw-acts">
              <button type="button" className="sw-btn" aria-pressed={p.bookmarked} onClick={p.onBookmark}>
                <Icon name="bookmark" size={18} />
                <span className="sw-btn-t">Bookmark</span>
              </button>
              <button
                type="button"
                className="sw-btn"
                onClick={p.onCopyLink}
                data-copied={p.copyState === 'copied' ? 'true' : undefined}
              >
                <Icon name="link" size={18} />
                <span className="sw-btn-t">{p.copyState === 'copied' ? 'Copied' : 'Copy link'}</span>
              </button>
              <a className="sw-btn sw-ghost" href={p.leetcodeUrl} target="_blank" rel="noopener noreferrer">
                <span className="sw-btn-t">Open on LeetCode</span>
                <Icon name="external" size={18} />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </div>
          </div>
        </div>
        {p.copyState === 'fallback' && p.fallbackUrl ? (
          <div className="sw-copyfb" role="status">
            <label htmlFor="sw-copy-url" className="sw-copyfb-l">
              {COPY_FALLBACK}
            </label>
            <input id="sw-copy-url" ref={fallbackRef} readOnly value={p.fallbackUrl} className="sw-copyfb-i" />
          </div>
        ) : null}
      </div>
    </div>
  );
}
