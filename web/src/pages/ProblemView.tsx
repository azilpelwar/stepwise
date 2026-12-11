/**
 * The Problem screen once the problem and its module are loaded (FR-7..FR-42, FR-49..FR-51, VS-35, VS-36,
 * EC-2..EC-23). Owns the page state (stage, example or custom input, approach, language, speed) and one player per
 * stage; the cards under `src/problem/` are presentational.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { useSearchParams } from 'react-router';
import type { ProblemDetail, SnippetLanguage } from '@/api/types';
import { Alert } from '@/components/ui';
import { getAppliedTheme } from '@/design/tokens';
import { useStoredSet } from '@/hooks/useStoredSet';
import { PERF_MARKS, markAfterPaint } from '@/lib/perf';
import { STORAGE_KEYS, addToSet, getString, hasInSet, removeFromSet, setString } from '@/lib/storage';
import { chapterStartIndices, clampFrame, keyMomentIndices } from '@/viz/engine/player';
import { EXPLAINER_MOTION_SPEED, explainerHoldMs, parseSpeed, type Speed } from '@/viz/engine/timing';
import type { Frame, Json, ProblemInput, Scenario as EngineScenario } from '@/viz/engine/types';
import { VizSettingsContext, describeFrame, type VizSettings } from '@/viz/primitives';
import { formatValue } from '@/viz/primitives/format';
import { sequenceRangeLabels } from '@/viz/primitives/rangeLane';
import { sequenceArcRoom } from '@/viz/primitives/stringGeometry';
import type { ProblemExplainerFrame, ProblemModule } from '@/viz/problems/types';
import { copyText } from '@/problem/clipboard';
import { CodePanel } from '@/problem/CodePanel';
import { encodeInput, linkParams, parseDeepLink, shareUrl, type Selection } from '@/problem/deepLink';
import { InputPanel } from '@/problem/InputPanel';
import { LockedCard } from '@/problem/LockedCard';
import { PlayerBar, type PlayerMarker } from '@/problem/PlayerBar';
import { ProblemCard, type ExampleView } from '@/problem/ProblemCard';
import { ProblemHeader } from '@/problem/ProblemHeader';
import { REVEAL, animate, glide, pin, wait } from '@/problem/reveal';
import { ApproachSelector, ComplexityCard, InsightCard, PanelCard, ProblemBar } from '@/problem/SolutionCards';
import { usePlayer } from '@/problem/usePlayer';
import { usePlayerKeys } from '@/problem/usePlayerKeys';
import { PHONE_QUERY, REDUCED_MOTION_QUERY, WIDE_QUERY, matches, useMedia } from '@/problem/useMedia';
import { VizCard } from '@/problem/VizCard';
import { VariablesPanel } from '@/viz/primitives';
import '@/problem/problem.css';

/** EC-9: traces over this many frames are not animated. */
const MAX_FRAMES = 2000;
const TOO_LARGE = 'This input is too large to animate. Try a smaller one.';

const CHAPTER_LABEL: Record<string, string> = {
  input: 'Input',
  goal: 'Goal',
  answer: 'Answer',
  'watch-out': 'Watch out',
};

/**
 * A value as the problem bar and example cards show it: strings quoted (`s = "[}"`, `s = ""`), also inside lists
 * (P08 `grid = ["11001", "10000"]`, as §9 writes it), else formatValue.
 */
function showValue(value: Json): string {
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => showValue(v)).join(', ')}]`;
  return formatValue(value);
}

/** "nums = [3, 8, 11, 5], target = 13" in io order. */
function inputLine(problem: ProblemDetail, input: ProblemInput): string {
  return problem.io.inputs.map((f) => `${f.name} = ${showValue(input[f.name] as Json)}`).join(', ');
}

const subscribeTheme = (cb: () => void) => {
  window.addEventListener('themechange', cb);
  return () => window.removeEventListener('themechange', cb);
};

function selectionKey(s: Selection): string {
  return s.kind === 'example' ? `ex${s.idx}` : `in${encodeInput(s.input)}`;
}

export function ProblemView({ problem, module }: { problem: ProblemDetail; module: ProblemModule }) {
  const slug = problem.slug;
  const [searchParams, setSearchParams] = useSearchParams();
  const reduced = useMedia(REDUCED_MOTION_QUERY);
  const phone = useMedia(PHONE_QUERY);

  const knownApproaches = useMemo(
    () => problem.approaches.filter((a) => Object.hasOwn(module.approaches, a.key)),
    [problem.approaches, module.approaches],
  );
  const defaultApproach = knownApproaches.find((a) => a.isDefault)?.key ?? knownApproaches[0]!.key;

  const traceFits = (input: ProblemInput) =>
    knownApproaches.every((a) => {
      try {
        return module.approaches[a.key]!.trace(input).length <= MAX_FRAMES;
      } catch {
        return false;
      }
    });

  // FR-49: the URL is read once, when the page opens.
  const [link] = useState(() =>
    parseDeepLink(searchParams, {
      approaches: knownApproaches,
      revealed: hasInSet(STORAGE_KEYS.revealed, slug),
      storedLang: getString(STORAGE_KEYS.lang),
      exampleCount: problem.examples.length,
      inputNames: problem.io.inputs.map((f) => f.name),
      acceptInput: (input) => module.inputs.validate(input).ok && traceFits(input),
    }),
  );

  const [stage, setStage] = useState<1 | 2>(link.stage);
  const [revealed, setRevealed] = useState(() => link.stage === 2 || hasInSet(STORAGE_KEYS.revealed, slug));
  const [selection, setSelection] = useState<Selection>(link.selection);
  const [approach, setApproach] = useState(link.approach);
  const [lang, setLang] = useState<SnippetLanguage>(link.lang);
  const [hintShown, setHintShown] = useState(false);
  const [showProblem, setShowProblem] = useState(false);
  const [notice, setNotice] = useState<string | null>(link.notice);
  const [ioFocus, setIoFocus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [announce, setAnnounce] = useState('');
  const [copyState, setCopyState] = useState<{ state: 'idle' | 'copied' | 'fallback'; url: string | null }>({
    state: 'idle',
    url: null,
  });
  const bookmarks = useStoredSet(STORAGE_KEYS.bookmarks);

  // ---- inputs and frames
  const example = selection.kind === 'example' ? problem.examples[selection.idx]! : null;
  const input: ProblemInput = example ? (example.input as ProblemInput) : (selection as { input: ProblemInput }).input;
  const scenario = example?.scenario ?? null;
  const names = scenario?.names as EngineScenario['names'] | undefined;
  const selKey = selectionKey(selection);
  const expected = useMemo<Json>(
    () => (example ? (example.expected as Json) : module.reference(input)),
    [example, module, input],
  );

  const explFrames = useMemo<ProblemExplainerFrame[]>(
    () =>
      module.explainer({
        input,
        expected,
        scenario: (scenario as EngineScenario | null) ?? null,
        watchOut: problem.watchOut,
      }),
    // selKey identifies the input; the objects are stable per selection
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selKey, module, problem.watchOut],
  );
  const traceFrames = useMemo<Frame[]>(
    () => module.approaches[approach]!.trace(input, names ? { names } : {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selKey, approach, module],
  );

  const examples: ExampleView[] = useMemo(
    () =>
      problem.examples.map((ex) => {
        const frames = module.explainer({
          input: ex.input as ProblemInput,
          expected: ex.expected as Json,
          scenario: ex.scenario as EngineScenario,
          watchOut: problem.watchOut,
        });
        const answer = [...frames].reverse().find((f) => f.chapter === 'answer') ?? frames[frames.length - 1];
        return {
          label: ex.label,
          line: `${inputLine(problem, ex.input as ProblemInput)} → ${formatValue(ex.expected as Json)}`,
          scenarioTitle: ex.scenario.title,
          scenarioIcon: ex.scenario.icon,
          preview: answer?.panels[module.leadPanel] ?? null,
        };
      }),
    [problem, module],
  );

  // ---- players (one per stage)
  const [explLoad, setExplLoad] = useState(() => ({
    nonce: 0,
    autoplay: false,
    index: link.stage === 1 && link.frame !== null ? clampFrame(link.frame, explFrames.length) : 0,
  }));
  const [traceLoad, setTraceLoad] = useState(() => ({
    nonce: 0,
    index: link.stage === 2 && link.frame !== null ? clampFrame(link.frame, traceFrames.length) : 0,
  }));
  const [initialSpeed] = useState<Speed>(() => parseSpeed(getString(STORAGE_KEYS.speed)));

  const explMarkers = useMemo(() => chapterStartIndices(explFrames), [explFrames]);
  // Arc room for a string lead panel, from the whole explainer sequence: no empty gutter when it never draws arcs,
  // and no layout jump when it does (VS-26).
  const leadArcRoom = useMemo(
    () => sequenceArcRoom(explFrames.map((f) => f.panels[module.leadPanel])),
    [explFrames, module.leadPanel],
  );
  // Range-label lane for an array / list lead panel, reserved for the whole sequence when any frame has a label.
  const explRangeLabels = useMemo(
    () => sequenceRangeLabels(explFrames.map((f) => f.panels[module.leadPanel])),
    [explFrames, module.leadPanel],
  );
  const traceRangeLabels = useMemo(
    () => sequenceRangeLabels(traceFrames.map((f) => f.panels[module.leadPanel])),
    [traceFrames, module.leadPanel],
  );
  const keyMoments = useMemo(() => keyMomentIndices(traceFrames), [traceFrames]);
  const explHolds = useMemo(() => explFrames.map((f) => explainerHoldMs(f.narration)), [explFrames]);
  const p1 = usePlayer(
    {
      key: `${selKey}|${explLoad.nonce}`,
      frameCount: explFrames.length,
      markers: explMarkers,
      holds: [],
      index: explLoad.index,
      autoplay: explLoad.autoplay,
      frameMs: explHolds,
    },
    { speed: 1, speedLocked: true },
  );
  const p2 = usePlayer(
    {
      key: `${selKey}|${approach}|${traceLoad.nonce}`,
      frameCount: traceFrames.length,
      markers: keyMoments,
      holds: keyMoments,
      index: traceLoad.index,
    },
    { speed: initialSpeed },
  );
  const active = stage === 1 ? p1 : p2;
  usePlayerKeys(active.dispatch, true);

  const explIndex = Math.min(p1.player.index, explFrames.length - 1);
  const traceIndex = Math.min(p2.player.index, traceFrames.length - 1);
  const ef = explFrames[explIndex]!;
  const tf = traceFrames[traceIndex]!;
  const prevTf = traceIndex > 0 ? traceFrames[traceIndex - 1]! : null;

  // ---- refs for the reveal transition
  const gridRef = useRef<HTMLDivElement>(null);
  const vizRef = useRef<HTMLElement>(null);
  const problemCardRef = useRef<HTMLElement>(null);
  const lockRef = useRef<HTMLElement>(null);
  const solutionHeadingRef = useRef<HTMLHeadingElement>(null);
  const stageRef = useRef(stage);
  useEffect(() => {
    stageRef.current = stage;
  }, [stage]);

  // NFR-1 (D-029): the first frame of the visualization is on screen.
  useEffect(() => markAfterPaint(PERF_MARKS.problemFirstFrame), []);

  // ---- once per page view
  useEffect(() => {
    setString(STORAGE_KEYS.lastOpened, slug);
    if (link.markRevealed) addToSet(STORAGE_KEYS.revealed, slug);
    document.title = `${problem.title} · Stepwise`;
    // FR-16: the explainer autoplays once per problem per browser, 400 ms after opening; never with reduced motion.
    if (
      link.stage !== 1 ||
      link.frame !== null ||
      matches(REDUCED_MOTION_QUERY) ||
      hasInSet(STORAGE_KEYS.explainerPlayed, slug)
    )
      return;
    const id = window.setTimeout(() => {
      if (stageRef.current !== 1) return;
      addToSet(STORAGE_KEYS.explainerPlayed, slug);
      p1.dispatch({ type: 'play' });
    }, 400);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // FR-35: the default approach's last frame marks the problem viewed.
  const traceAtEnd = stage === 2 && traceFrames.length > 1 && traceIndex === traceFrames.length - 1;
  useEffect(() => {
    if (traceAtEnd && approach === defaultApproach) addToSet(STORAGE_KEYS.viewed, slug);
  }, [traceAtEnd, approach, defaultApproach, slug]);

  // FR-49, EC-2: on open, a URL that carries parameters is normalized once (replace): the frame is dropped and
  // every bad value is replaced by the one the page fell back to. A bare /p/:id stays bare.
  useEffect(() => {
    if (searchParams.toString() === '') return;
    const canonical = linkParams({
      stage: link.stage,
      approach: link.approach,
      lang: link.lang,
      selection: link.selection,
    });
    if (canonical.toString() !== searchParams.toString())
      setSearchParams(canonical, { replace: true, preventScrollReset: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // FR-49: replaceState when stage, approach, language or example changes (not on open; never the frame).
  const linkKey = `${stage}|${approach}|${lang}|${selKey}`;
  const firstLink = useRef(linkKey);
  useEffect(() => {
    if (firstLink.current === linkKey) return;
    firstLink.current = '';
    setSearchParams(linkParams({ stage, approach, lang, selection }), { replace: true, preventScrollReset: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkKey]);

  // ---- actions
  const chooseExample = (idx: number, fromStage1: boolean) => {
    setNotice(null);
    setSelection({ kind: 'example', idx });
    setExplLoad((l) => ({ nonce: l.nonce + 1, autoplay: fromStage1, index: 0 }));
    setTraceLoad((l) => ({ nonce: l.nonce + 1, index: 0 }));
  };

  const runCustom = (custom: ProblemInput): string | null => {
    if (!traceFits(custom)) return TOO_LARGE;
    setNotice(null);
    setSelection({ kind: 'custom', input: custom });
    setExplLoad((l) => ({ nonce: l.nonce + 1, autoplay: false, index: 0 }));
    setTraceLoad((l) => ({ nonce: l.nonce + 1, index: 0 }));
    return null;
  };

  const chooseApproach = (key: string) => {
    if (key === approach) return;
    setApproach(key);
    setTraceLoad((l) => ({ nonce: l.nonce + 1, index: 0 }));
  };

  const chooseLang = (l: SnippetLanguage) => {
    setLang(l);
    setString(STORAGE_KEYS.lang, l);
    p2.dispatch({ type: 'set-language' });
  };

  const chooseSpeed = (s: Speed) => {
    p2.dispatch({ type: 'set-speed', speed: s });
    setString(STORAGE_KEYS.speed, String(s));
  };

  const toStage1AtEnd = () => {
    setStage(1);
    setExplLoad((l) => ({ nonce: l.nonce + 1, autoplay: false, index: explFrames.length - 1 }));
  };

  const onStage = (target: 1 | 2) => {
    if (busy || target === stage) return;
    if (target === 1) {
      p2.dispatch({ type: 'pause' });
      toStage1AtEnd();
    } else if (revealed) {
      p1.dispatch({ type: 'pause' });
      setStage(2);
    }
  };

  // VS-35: locked card fades (0–150 ms) while the problem card collapses (0–250 ms); then the layout switches, the
  // viz card glides and the Stage 2 panels slide in (250–500 ms) while insight / problem bar / complexity fade in
  // (200–450 ms). Every animation is pinned to the click time `t0`, so the reveal ends ≤ 500 ms after the click.
  const reveal = async (clickedAt?: number) => {
    if (busy) return;
    // The click's timeStamp shares performance.now()'s clock in browsers; fall back where it does not (jsdom).
    const now = performance.now();
    const t0 = clickedAt !== undefined && clickedAt <= now && now - clickedAt < 1000 ? clickedAt : now;
    p1.dispatch({ type: 'pause' });
    addToSet(STORAGE_KEYS.revealed, slug);
    const switchTo2 = () =>
      flushSync(() => {
        setRevealed(true);
        setShowProblem(false);
        setStage(2);
        setTraceLoad((l) => ({ nonce: l.nonce + 1, index: 0 }));
      });
    if (reduced) {
      switchTo2();
      solutionHeadingRef.current?.focus();
      setAnnounce('Solution revealed');
      return;
    }
    setBusy(true);
    const before = vizRef.current?.getBoundingClientRect() ?? null;
    pin(animate(lockRef.current, [{ opacity: 1 }, { opacity: 0 }], { duration: REVEAL.fade, fill: 'forwards' }), t0, 0);
    const card = problemCardRef.current;
    if (card) {
      card.style.overflow = 'hidden';
      pin(
        animate(
          card,
          [
            { height: `${card.offsetHeight}px`, opacity: 1 },
            { height: '0px', opacity: 0, paddingTop: '0px', paddingBottom: '0px' },
          ],
          {
            duration: REVEAL.collapse,
            fill: 'forwards',
          },
        ),
        t0,
        0,
      );
    }
    await wait(Math.max(0, t0 + REVEAL.collapse - performance.now()));
    switchTo2();
    setBusy(false);
    pin(glide(vizRef.current as HTMLElement | null, before, REVEAL.glide), t0, REVEAL.collapse);
    const grid = gridRef.current;
    const fromSide = matches(WIDE_QUERY) ? 'translateX(24px)' : 'translateY(12px)';
    grid?.querySelectorAll('[data-reveal="slide"]').forEach((el) =>
      pin(
        animate(
          el,
          [
            { opacity: 0, transform: fromSide },
            { opacity: 1, transform: 'none' },
          ],
          { duration: REVEAL.glide, fill: 'backwards' },
        ),
        t0,
        REVEAL.collapse,
      ),
    );
    grid
      ?.querySelectorAll('[data-reveal="fade"]')
      .forEach((el) =>
        pin(
          animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: REVEAL.glide, fill: 'backwards' }),
          t0,
          REVEAL.fadeInAt,
        ),
      );
    solutionHeadingRef.current?.focus({ preventScroll: true });
    setAnnounce('Solution revealed');
  };

  // FR-19, EC-19: Hide solution reverses the reveal; Stage 1 shows the explainer's last frame without autoplay.
  const hide = async () => {
    if (busy) return;
    p2.dispatch({ type: 'pause' });
    removeFromSet(STORAGE_KEYS.revealed, slug);
    const switchTo1 = () =>
      flushSync(() => {
        setRevealed(false);
        toStage1AtEnd();
      });
    const focusReveal = () =>
      lockRef.current?.querySelector<HTMLButtonElement>('.sw-pri')?.focus({ preventScroll: true });
    if (reduced) {
      switchTo1();
      focusReveal();
      setAnnounce('Solution hidden');
      return;
    }
    setBusy(true);
    gridRef.current
      ?.querySelectorAll('[data-reveal]')
      .forEach((el) => animate(el, [{ opacity: 1 }, { opacity: 0 }], { duration: REVEAL.fade, fill: 'forwards' }));
    await wait(REVEAL.fade);
    const before = vizRef.current?.getBoundingClientRect() ?? null;
    switchTo1();
    setBusy(false);
    glide(vizRef.current as HTMLElement | null, before, REVEAL.glide);
    for (const el of [problemCardRef.current, lockRef.current])
      animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: REVEAL.glide });
    focusReveal();
    setAnnounce('Solution hidden');
  };

  const copyLink = async () => {
    const url = shareUrl(window.location.origin, problem.id, {
      stage,
      approach,
      lang,
      selection,
      frame: stage === 1 ? explIndex : traceIndex,
    });
    const ok = await copyText(url);
    setCopyState({ state: ok ? 'copied' : 'fallback', url });
    if (ok)
      window.setTimeout(() => setCopyState((c) => (c.state === 'copied' ? { state: 'idle', url: null } : c)), 1400);
  };

  // ---- view data
  const activeIdx = selection.kind === 'example' ? selection.idx : -1;
  const exampleLabel = example ? example.label : 'Custom input';
  const layout1 = module.explainerLayout;
  const approachModule = module.approaches[approach]!;
  const badgeInput = approachModule.layout.flatMap((r) => ('columns' in r ? r.columns : [r])).find((s) => s.badge)
    ?.badge?.input;
  const ioTargets = Object.fromEntries(problem.io.inputs.map((f) => [f.name, f.name]));
  const resultLines = (value: Json) => module.resultDetails(input, value, names);

  const problemCard = (
    <ProblemCard
      ref={problemCardRef}
      problem={problem}
      examples={examples}
      active={activeIdx}
      onExample={(k) => chooseExample(k, stage === 1)}
      onIoFocus={setIoFocus}
      ioTargets={ioTargets}
    />
  );

  const explainerCard = (
    <VizCard
      ref={vizRef}
      heading="See the problem"
      headingId="sw-viz-h"
      sub={exampleLabel}
      layout={layout1}
      panels={ef.panels}
      narration={ef.narration}
      label={describeFrame(ef.narration, ef.panels)}
      animate={p1.animate}
      frameKey={`${slug}|1|${selKey}|${explIndex}`}
      scenario={scenario}
      pieces={{
        badge: ef.badge
          ? { value: ef.badge.value, emphasized: ef.badge.emphasized, visible: true }
          : { value: null, visible: false },
        goal: ef.goal ?? '',
        result: ef.output !== undefined ? { value: ef.output, label: 'Output', details: resultLines(ef.output) } : null,
        leadOptions: { enter: !!ef.enter, arcRoom: leadArcRoom, rangeLabels: explRangeLabels },
      }}
      ioFocus={ioFocus}
      player={
        <PlayerBar
          player={p1.player}
          dispatch={p1.dispatch}
          variant="chapters"
          markers={explMarkers.map<PlayerMarker>((i) => ({
            index: i,
            label: CHAPTER_LABEL[explFrames[i]!.chapter] ?? explFrames[i]!.chapter,
          }))}
        />
      }
    />
  );

  const solutionCard = (
    <VizCard
      ref={vizRef}
      heading="Watch the solution"
      headingId="sw-viz-h"
      sub={exampleLabel}
      layout={approachModule.layout}
      panels={tf.panels}
      narration={tf.narration}
      keyMoment={tf.keyMoment?.label ?? null}
      label={describeFrame(tf.narration, tf.panels)}
      animate={p2.animate}
      effects={tf.effects}
      frameKey={`${slug}|2|${selKey}|${approach}|${traceIndex}`}
      scenario={scenario}
      compactScenario
      pieces={{
        badge: badgeInput ? { value: input[badgeInput] as Json, visible: true } : null,
        result:
          tf.result !== undefined ? { value: tf.result, label: 'Returned', details: resultLines(tf.result) } : null,
        counter: tf.counter,
        compare: tf.compare ? { ...tf.compare, title: tf.keyMoment?.label } : null,
        leadOptions: { rangeLabels: traceRangeLabels },
      }}
      player={
        <PlayerBar
          player={p2.player}
          dispatch={p2.dispatch}
          variant="moments"
          markers={keyMoments.map<PlayerMarker>((i) => ({
            index: i,
            label: traceFrames[i]!.keyMoment?.label ?? 'Key moment',
          }))}
          onSpeed={chooseSpeed}
          fixed={phone}
        />
      }
    />
  );

  // Page-wide viz settings (VS-36): reduced motion makes every viz transition and effect instant; Stage 1 motions run at the
  // explainer pace (D-047).
  const theme = useSyncExternalStore(subscribeTheme, getAppliedTheme, () => 'light' as const);
  const vizSpeed = stage === 1 ? EXPLAINER_MOTION_SPEED : p2.player.speed;
  const vizSettings = useMemo<VizSettings>(
    () => ({ speed: vizSpeed, reducedMotion: reduced, theme }),
    [vizSpeed, reduced, theme],
  );

  const approachObj = knownApproaches.find((a) => a.key === approach)!;
  const resultText = formatValue(expected);
  const barText = `${example ? `${example.label} (${example.scenario.title})` : 'Custom'} · ${inputLine(problem, input)} → ${resultText}`;

  return (
    <VizSettingsContext.Provider value={vizSettings}>
      <div
        className={`animate-fade-in sw-page${phone && stage === 2 ? ' sw-has-player' : ''}${phone && stage === 1 ? ' sw-has-lockbar' : ''}`}
      >
        <ProblemHeader
          lcNumber={problem.lcNumber}
          title={problem.title}
          difficulty={problem.difficulty}
          patternName={problem.pattern.name}
          leetcodeUrl={problem.leetcodeUrl}
          bookmarked={bookmarks.items.has(slug)}
          onBookmark={() => bookmarks.toggle(slug)}
          onCopyLink={() => void copyLink()}
          copyState={copyState.state}
          fallbackUrl={copyState.url}
          stage={stage}
          revealed={revealed}
          onStage={onStage}
          approachSelector={
            stage === 2 && knownApproaches.length > 1 ? (
              <ApproachSelector approaches={knownApproaches} selected={approach} onSelect={chooseApproach} />
            ) : null
          }
        />
        <div className="sw-wrap sw-main">
          {notice ? (
            <div className="sw-notice">
              <Alert tone="info">{notice}</Alert>
            </div>
          ) : null}
          {stage === 1 ? (
            <div className="sw-grid" data-stage="1" ref={gridRef}>
              <div className="sw-col">{problemCard}</div>
              <div className="sw-col">{explainerCard}</div>
              <div className="sw-full">
                <LockedCard
                  ref={lockRef}
                  hint={problem.hint}
                  hintShown={hintShown}
                  onHint={() => setHintShown(true)}
                  onReveal={(e) => void reveal(e.timeStamp)}
                  busy={busy}
                />
              </div>
            </div>
          ) : (
            <div className="sw-grid" data-stage="2" ref={gridRef}>
              <div className="sw-full">
                <ProblemBar
                  text={barText}
                  showProblem={showProblem}
                  onToggleProblem={() => setShowProblem((s) => !s)}
                  onHide={() => void hide()}
                />
                {showProblem ? <div id="sw-problem-card">{problemCard}</div> : null}
              </div>
              <div className="sw-col">
                <InsightCard text={approachObj.insight} />
                {solutionCard}
              </div>
              <div className="sw-col">
                <CodePanel
                  ref={solutionHeadingRef}
                  snippets={approachObj.snippets}
                  lang={lang}
                  onLang={chooseLang}
                  step={tf.step}
                  prevStep={prevTf?.step ?? null}
                  compact={phone}
                  approachKey={approach}
                />
                <PanelCard title="Variables" id="sw-vars" collapsible={phone} testId="variables">
                  <VariablesPanel vars={tf.vars} previous={prevTf?.vars ?? null} />
                </PanelCard>
                <InputPanel
                  labels={problem.examples.map((e) => e.label)}
                  active={activeIdx}
                  onExample={(k) => chooseExample(k, false)}
                  fields={problem.io.inputs}
                  inputs={module.inputs}
                  current={input}
                  onRun={runCustom}
                  collapsible={phone}
                />
              </div>
              <div className="sw-full">
                <ComplexityCard approaches={knownApproaches} selected={approach} />
              </div>
            </div>
          )}
        </div>
        <div className="sr-only" aria-live="polite" data-testid="announce">
          {announce}
        </div>
      </div>
    </VizSettingsContext.Provider>
  );
}
