import type { ReactNode } from 'react';
import { FOOTER_TEXT } from '@/components/nav';
import { Card, DataTable, Icon, IconWell, PageShell, type Column, type IconName } from '@/components/ui';
import { buildDocsFromEnv, type BuildDoc } from '@/lib/buildLinks';
import { ArrayView, useCompact } from '@/viz/primitives';
import type { ArrayViewState } from '@/viz/engine/schemas/array';
import type { VisualState } from '@/viz/engine/types';

/* ---------- How a problem works ---------- */

const HOW_IT_WORKS: { icon: IconName; title: string; body: string }[] = [
  {
    icon: 'eye',
    title: '1 · Understand the problem',
    body: 'A short summary, the input and output, three examples and an animation of what the problem asks. The solution stays hidden until you choose to see it.',
  },
  {
    icon: 'lightbulb',
    title: '2 · Solution',
    body: 'Reveal solution opens the second stage: the algorithm animated step by step, its code in Python, JavaScript and TypeScript with the current line highlighted, a sentence per step and the live variable values.',
  },
  {
    icon: 'map',
    title: 'Scenarios',
    body: 'Every example is a small real-world story, such as spending a gift card exactly, so the inputs and the answer mean something before any code appears.',
  },
  {
    icon: 'route',
    title: 'Approaches',
    body: 'A problem has up to three approaches, each with its own animation. Switch between them to compare: the complexity table and a final comparison bar show the difference in cost.',
  },
];

/* ---------- Player shortcuts (FR-24 to FR-28) ---------- */

interface Shortcut {
  keys: string[][];
  action: string;
}

/** Keys exactly as SPEC FR-24..FR-28 list them. Each inner array is one combination. */
const SHORTCUTS: Shortcut[] = [
  { keys: [['Space']], action: 'Play or pause (Replay at the last step)' },
  { keys: [['←'], ['→']], action: 'Step back or forward one step' },
  { keys: [['Home'], ['End']], action: 'Jump to the start or the end' },
  {
    keys: [
      ['Shift', '←'],
      ['Shift', '→'],
    ],
    action: 'Previous or next key moment (chapters in stage 1)',
  },
  { keys: [['←'], ['→']], action: 'With the scrubber focused: move along the scrubber' },
];

function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex min-w-[26px] items-center justify-center rounded-ds-sm border border-ds-border bg-ds-canvas px-1.5 py-0.5 font-mono text-[12.5px] text-ds-text">
      {children}
    </kbd>
  );
}

function KeyCombos({ keys }: { keys: string[][] }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {keys.map((combo, i) => (
        <span key={combo.join('+')} className="inline-flex items-center gap-1.5">
          {i > 0 && <span className="text-ds-muted">/</span>}
          {combo.map((k, j) => (
            <span key={k} className="inline-flex items-center gap-1">
              {j > 0 && <span className="text-ds-muted">+</span>}
              <Kbd>{k}</Kbd>
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}

const shortcutColumns: Column<Shortcut>[] = [
  { key: 'keys', header: 'Keys', cell: (s) => <KeyCombos keys={s.keys} /> },
  { key: 'action', header: 'Action', cell: (s) => s.action },
];

/* ---------- Legend of visual states (SPEC §6.1, VS-3) ---------- */

interface LegendItem {
  key: string;
  name: string;
  meaning: string;
  cue: string;
  view: ArrayViewState;
}

const one = (state: VisualState, value = 7): ArrayViewState => ({
  kind: 'array',
  cells: [{ value, state }],
  pointers: [],
  ranges: [],
  arcs: [],
});

const LEGEND: LegendItem[] = [
  { key: 'default', name: 'default', meaning: 'Untouched', cue: 'Plain card with a border', view: one('default') },
  { key: 'active', name: 'active', meaning: 'Processed this step', cue: 'Filled, with a ring', view: one('active') },
  { key: 'compare', name: 'compare', meaning: 'Being read or compared', cue: 'Heavier outline', view: one('compare') },
  {
    key: 'range',
    name: 'range',
    meaning: 'Inside the current window, segment or sorted half',
    cue: 'Band with bracket ends',
    view: {
      kind: 'array',
      cells: [
        { value: 2, state: 'range' },
        { value: 5, state: 'range' },
      ],
      pointers: [],
      ranges: [{ from: 0, to: 1, state: 'range' }],
      arcs: [],
    },
  },
  { key: 'done', name: 'done', meaning: 'Processed, no longer relevant', cue: 'Grey fill, lighter text', view: one('done') },
  { key: 'found', name: 'found', meaning: 'Part of the answer', cue: 'Check badge', view: one('found') },
  { key: 'rejected', name: 'rejected', meaning: 'Ruled out or invalid', cue: 'Dashed outline, value struck through', view: one('rejected') },
  { key: 'ghost', name: 'ghost', meaning: 'Best so far, kept for reference', cue: 'Dashed outline and a "best" label', view: one('ghost') },
  { key: 'new', name: 'new', meaning: 'Just inserted, for one step', cue: 'Tinted fill with an accent border', view: one('new') },
  {
    key: 'pointer',
    name: 'pointer tag',
    meaning: 'A variable pointing at an element, named exactly as in the code',
    cue: 'The main pointer is highlighted; two on one element stack',
    view: {
      kind: 'array',
      cells: [
        { value: 3, state: 'default' },
        { value: 8, state: 'default' },
      ],
      pointers: [
        { name: 'i', index: 0, primary: true },
        { name: 'j', index: 1 },
      ],
      ranges: [],
      arcs: [],
    },
  },
];

function LegendVisual({ view }: { view: ArrayViewState }) {
  const compact = useCompact();
  // Without pointer tags the row reserved for them above the cells stays empty: pull the cells up into it.
  const crop = view.pointers.length > 0 ? 0 : compact ? 44 : 50;
  return (
    <div aria-hidden="true" className="w-[120px] shrink-0 overflow-hidden">
      <div style={{ marginTop: -crop }}>
        <ArrayView state={view} />
      </div>
    </div>
  );
}

/* ---------- How Stepwise was built (FR-44) ---------- */

function BuildDocItem({ doc }: { doc: BuildDoc }) {
  const name = <code className="font-mono text-[13.5px]">{doc.path}</code>;
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
      {doc.href ? (
        <a
          href={doc.href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-ds-accent-text underline-offset-4 hover:underline"
        >
          {name}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      ) : (
        <span className="text-ds-text">{name}</span>
      )}
      <span className="text-sm text-ds-muted">{doc.label}</span>
    </li>
  );
}

/* ---------- Page ---------- */

function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <Card>
        <h2 id={id} className="text-lg font-medium tracking-tight text-ds-text">
          {title}
        </h2>
        {description && <p className="mt-1 text-sm text-ds-muted">{description}</p>}
        <div className="mt-4 text-[15px] leading-relaxed text-ds-text">{children}</div>
      </Card>
    </section>
  );
}

export function About() {
  const docs = buildDocsFromEnv();
  const linked = docs.some((d) => d.href);

  return (
    <PageShell
      title="About Stepwise"
      description="A free, step-by-step visual guide to 13 classic coding-interview problems."
    >
      <Section id="about-what" title="What Stepwise is">
        <div className="max-w-3xl space-y-3">
          <p>
            Stepwise teaches 13 classic coding-interview problems through animated visualizations you can play, pause
            and step through. It is for engineers who want to understand why a solution works, not just what it is.
          </p>
          <p>
            There is no login and nothing to install. Your progress, bookmarks and settings stay in this browser.
          </p>
        </div>
      </Section>

      <Section id="about-how" title="How a problem works" description="Two stages, real-world scenarios and one or more approaches.">
        <ul className="grid gap-6 md:grid-cols-2">
          {HOW_IT_WORKS.map((item) => (
            <li key={item.title} className="flex gap-4">
              <IconWell>
                <Icon name={item.icon} size={18} />
              </IconWell>
              <div className="min-w-0">
                <h3 className="font-medium text-ds-text">{item.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-ds-muted">{item.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <section aria-labelledby="about-shortcuts">
        <Card flush>
          <div className="border-b border-ds-border px-6 py-4">
            <h2 id="about-shortcuts" className="text-lg font-medium tracking-tight text-ds-text">
              Player shortcuts
            </h2>
            <p className="mt-1 text-sm text-ds-muted">
              Shortcuts are ignored while you type in a field. Space is ignored when a button has focus, so it presses
              that button instead.
            </p>
          </div>
          <DataTable
            caption="Player keyboard shortcuts"
            columns={shortcutColumns}
            rows={SHORTCUTS}
            rowKey={(s) => s.action}
          />
        </Card>
      </section>

      <Section
        id="about-legend"
        title="What the colours and marks mean"
        description="Every element in an animation is in one of these states. Each has a shape or text cue as well as a colour."
      >
        <ul className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          {LEGEND.map((item) => (
            <li key={item.key} className="flex items-center gap-4" data-legend={item.key}>
              <LegendVisual view={item.view} />
              <div className="min-w-0">
                <p className="font-mono text-[13.5px] font-medium text-ds-text">{item.name}</p>
                <p className="text-sm text-ds-text">{item.meaning}</p>
                <p className="text-[13px] text-ds-muted">{item.cue}</p>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="about-built" title="How Stepwise was built">
        <div className="max-w-3xl space-y-3">
          <p>
            Stepwise was built by AI coding agents working inside an agent harness, with a human setting the direction.
            The work started from a written specification, which the agents turned into a plan of small slices. Each
            slice was built tests first and then checked by an independent reviewer agent before it was committed. Most
            of the build ran in auto mode, where an orchestrating agent stood in for the human between steps and logged
            every decision it made.
          </p>
          <p className="text-sm text-ds-muted">
            {linked ? 'The documents from that build, in the public repository:' : 'The documents from that build, in the repository:'}
          </p>
        </div>
        <ul className="mt-2 max-w-3xl divide-y divide-ds-border border-y border-ds-border">
          {docs.map((doc) => (
            <BuildDocItem key={doc.path} doc={doc} />
          ))}
        </ul>
      </Section>

      <Section id="about-credits" title="Credits and disclaimer">
        <div className="max-w-3xl space-y-3">
          <p>{FOOTER_TEXT}</p>
          <p className="text-sm text-ds-muted">
            Each problem links to its page on leetcode.com. Built with React, Vite, Tailwind CSS, Fastify and
            PostgreSQL. Type set in Inter and JetBrains Mono; icons from Line Awesome.
          </p>
        </div>
      </Section>

      <Section id="about-licence" title="Licence">
        <p className="max-w-3xl">
          The solution code shown in Stepwise is released under the MIT licence: you may use, copy, change and share it,
          keeping the copyright and licence notice.
        </p>
      </Section>
    </PageShell>
  );
}
