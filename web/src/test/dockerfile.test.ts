import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/** web/Dockerfile, read as text: the image build itself needs Docker, this checks its shape (FR-44). */
const dockerfile = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'Dockerfile'), 'utf8');
const stages = dockerfile
  .split(/^FROM /m)
  .slice(1)
  .map((block) => {
    const [head = '', ...rest] = block.split('\n');
    const name = /\bAS\s+(\S+)/i.exec(head)?.[1] ?? '';
    const body = rest.filter((l) => l.trim() && !l.trim().startsWith('#'));
    return { head: head.trim(), name, body };
  });

describe('web/Dockerfile', () => {
  it('the autodocs fallback stage is a real layer, so a plain `docker build web` works without BuildKit extras', () => {
    const autodocs = stages.find((s) => s.name === 'autodocs');
    expect(autodocs).toBeDefined();
    // A bare `FROM scratch` with no instructions produces no image under the classic builder.
    expect(autodocs!.body.length).toBeGreaterThan(0);
    const source = /COPY --from=(\S+)/.exec(autodocs!.body.join('\n'))?.[1];
    expect(stages.some((s) => s.name === source && s.body.some((l) => /^RUN /.test(l)))).toBe(true);
  });

  it('the build stage copies the autodocs context into /docs/auto (compose overrides it via additional_contexts)', () => {
    expect(dockerfile).toMatch(/^COPY --from=autodocs \. \/docs\/auto\/$/m);
    expect(stages.findIndex((s) => s.name === 'autodocs')).toBeLessThan(stages.findIndex((s) => s.name === 'build'));
  });
});
