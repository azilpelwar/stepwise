import type { ReactNode } from 'react';
import { REPO_URL } from '@/components/nav';
import { Card, Icon, IconWell, PageShell, type IconName } from '@/components/ui';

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

/* ---------- Page ---------- */

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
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
          <p>There is no login and nothing to install. Your progress, bookmarks and settings stay in this browser.</p>
        </div>
      </Section>

      <Section
        id="about-how"
        title="How a problem works"
        description="Two stages, real-world scenarios and one or more approaches."
      >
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
        <p className="mt-6 text-sm text-ds-muted" data-testid="about-help-pointer">
          Player shortcuts and what the colours and marks mean are in the help panel: press the ? button next to the
          step count on any problem&rsquo;s player.
        </p>
      </Section>

      <Section id="about-built" title="How Stepwise was built">
        <p className="max-w-3xl">
          Stepwise was built by coding agents inside Ankur Zilpelwar&rsquo;s agent harness, working from a written spec.
          Ankur set the direction and reviewed the work; the code is{' '}
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-ds-accent-text underline underline-offset-4"
          >
            on GitHub<span className="sr-only"> (opens in a new tab)</span>
          </a>
          .
        </p>
      </Section>

      <Section id="about-credits" title="Credits and disclaimer">
        <div className="max-w-3xl space-y-3">
          <p className="font-medium">Not affiliated with LeetCode.</p>
          <p>
            Problem summaries, examples and scenarios are original. Each problem links to its page on leetcode.com.
          </p>
          <p className="text-sm text-ds-muted">
            Built with React, Vite, Tailwind CSS, Fastify and PostgreSQL. Type set in Inter and JetBrains Mono; icons
            from Line Awesome.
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
