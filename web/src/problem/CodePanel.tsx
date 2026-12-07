/**
 * Code panel (FR-36..FR-38, EC-3): tabs Python / JavaScript / TypeScript in fixed order, "Copy code" (no step
 * markers; EC-15 fallback selects the code), line numbers, monochrome highlighting from the API tokens, current-step
 * lines (accent-soft-strong, 3px accent bar, accent line number), previous-step lines (canvas) and scrolling inside the
 * panel only. Helpers / Definitions blocks are collapsed. Below 640px: current lines ± 2 with "Show full code".
 */
import { forwardRef, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Snippet, SnippetLanguage, SnippetLine } from '@/api/types';
import { LANGUAGE_TABS, snippetText } from './code';
import { copyText, COPY_FALLBACK, selectContents } from './clipboard';

function Tokens({ line }: { line: SnippetLine }) {
  if (line.tokens.length === 0) return <> </>;
  return (
    <>
      {line.tokens.map((t, i) => {
        if (t.t === 'kw') return <b key={i}>{t.v}</b>;
        if (t.t === 'num' || t.t === 'str') return <i key={i}>{t.v}</i>;
        if (t.t === 'com') return <s key={i}>{t.v}</s>;
        return <span key={i}>{t.v}</span>;
      })}
    </>
  );
}

function Block({ title, lines }: { title: string; lines: SnippetLine[] }) {
  return (
    <details className="sw-codeblock">
      <summary>{title}</summary>
      <div className="sw-lines">
        {lines.map((l, n) => (
          <div key={n} className="sw-ln">
            <span className="sw-no">{n + 1}</span>
            <span>
              <Tokens line={l} />
            </span>
          </div>
        ))}
      </div>
    </details>
  );
}

export type CodePanelProps = {
  snippets: Record<SnippetLanguage, Snippet>;
  lang: SnippetLanguage;
  onLang: (lang: SnippetLanguage) => void;
  step: string;
  prevStep: string | null;
  /** Below 640px: show the current lines ± 2 until "Show full code". */
  compact: boolean;
  /** Changes with approach so the panel resets its scroll. */
  approachKey: string;
};

export const CodePanel = forwardRef<HTMLHeadingElement, CodePanelProps>(function CodePanel(
  { snippets, lang, onLang, step, prevStep, compact, approachKey },
  headingRef,
) {
  const snippet = snippets[lang];
  const [copy, setCopy] = useState<'idle' | 'copied' | 'fallback'>('idle');
  const [full, setFull] = useState(false);
  const preRef = useRef<HTMLDivElement>(null);
  const linesRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const current = snippet.lines.map((l, n) => (l.steps.includes(step) ? n : -1)).filter((n) => n >= 0);
  const showAll = !compact || full;
  const lo = current.length ? Math.max(0, current[0]! - 2) : 0;
  const hi = current.length
    ? Math.min(snippet.lines.length - 1, current[current.length - 1]! + 2)
    : Math.min(4, snippet.lines.length - 1);

  // FR-38: keep the current lines in view by scrolling the panel, never the page.
  useLayoutEffect(() => {
    const pre = preRef.current;
    const cur = pre?.querySelector<HTMLElement>('[data-current="true"]');
    if (!pre || !cur) return;
    const top = cur.offsetTop;
    if (top < pre.scrollTop || top > pre.scrollTop + pre.clientHeight - 60)
      pre.scrollTop = Math.max(0, top - pre.clientHeight / 3);
  }, [step, lang, approachKey, showAll]);

  const onCopy = async () => {
    const ok = await copyText(snippetText(snippet));
    if (ok) setCopy('copied');
    else {
      setCopy('fallback');
      selectContents(linesRef.current);
    }
    window.setTimeout(() => setCopy('idle'), ok ? 1400 : 4000);
  };

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, k: number) => {
    let next = -1;
    if (e.key === 'ArrowRight') next = (k + 1) % LANGUAGE_TABS.length;
    else if (e.key === 'ArrowLeft') next = (k + LANGUAGE_TABS.length - 1) % LANGUAGE_TABS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = LANGUAGE_TABS.length - 1;
    if (next < 0) return;
    e.preventDefault();
    onLang(LANGUAGE_TABS[next]![0]);
    tabRefs.current[next]?.focus();
  };

  return (
    <section
      className="sw-card sw-flush sw-codep"
      aria-labelledby="sw-solution-h"
      data-reveal="slide"
      data-testid="code-panel"
    >
      <h2 className="sr-only" id="sw-solution-h" tabIndex={-1} ref={headingRef}>
        Solution
      </h2>
      <div className="sw-tabs">
        <div role="tablist" aria-label="Language" className="sw-tablist">
          {LANGUAGE_TABS.map(([key, name], k) => (
            <button
              key={key}
              ref={(el) => {
                tabRefs.current[k] = el;
              }}
              type="button"
              role="tab"
              id={`sw-tab-${key}`}
              aria-selected={key === lang}
              aria-controls="sw-code"
              tabIndex={key === lang ? 0 : -1}
              className="sw-tab"
              onClick={() => onLang(key)}
              onKeyDown={(e) => onTabKey(e, k)}
            >
              {name}
            </button>
          ))}
        </div>
        <button type="button" className="sw-btn sw-sm sw-copyc" onClick={() => void onCopy()}>
          <span>{copy === 'copied' ? 'Copied' : copy === 'fallback' ? COPY_FALLBACK : 'Copy code'}</span>
        </button>
      </div>
      {snippet.definitions?.lines.length ? <Block title="Definitions" lines={snippet.definitions.lines} /> : null}
      {snippet.helpers?.lines.length ? <Block title="Helpers" lines={snippet.helpers.lines} /> : null}
      <div
        className="sw-pre"
        ref={preRef}
        role="tabpanel"
        id="sw-code"
        aria-labelledby={`sw-tab-${lang}`}
        tabIndex={0}
        data-testid="code"
      >
        <div ref={linesRef} className="sw-lines">
          {snippet.lines.map((l, n) => {
            if (!showAll && (n < lo || n > hi)) return null;
            const cur = l.steps.includes(step);
            const prev = !cur && prevStep !== null && l.steps.includes(prevStep);
            return (
              <div
                key={n}
                className="sw-ln"
                data-current={cur ? 'true' : undefined}
                data-prev={prev ? 'true' : undefined}
                data-line={n + 1}
              >
                <span className="sw-no">{n + 1}</span>
                <span>
                  <Tokens line={l} />
                </span>
              </div>
            );
          })}
        </div>
      </div>
      {compact ? (
        <div className="sw-codemore">
          <button
            type="button"
            className="sw-btn sw-sm"
            aria-expanded={full}
            aria-controls="sw-code"
            onClick={() => setFull((f) => !f)}
          >
            {full ? 'Show current lines' : 'Show full code'}
          </button>
        </div>
      ) : null}
    </section>
  );
});
