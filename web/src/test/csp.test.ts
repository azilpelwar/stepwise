import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  buildCsp,
  CSP_SNIPPET_FILE,
  inlineScriptHashes,
  NGINX_CSP_PATH,
  nginxCspSnippet,
  pagesCsp,
  withCspMeta,
} from '../../vite-csp';

/** NFR-5 / D-019: the web container's Content-Security-Policy (red-team finding RT-4: nginx sent none). */
const webDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (f: string) => readFileSync(join(webDir, f), 'utf8');
const directives = (csp: string) =>
  Object.fromEntries(
    csp.split(';').map((d) => {
      const [k = '', ...v] = d.trim().split(/\s+/);
      return [k, v];
    }),
  );

describe('theme script hash', () => {
  it('hashes exactly the inline theme script in index.html', () => {
    const html = read('index.html');
    const body = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';
    expect(body).toContain('data-theme');
    const expected = `'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`;
    expect(inlineScriptHashes(html)).toEqual([expected]);
  });

  it('ignores scripts with a src attribute and changes when the script changes', () => {
    expect(inlineScriptHashes('<script type="module" src="/assets/a.js"></script>')).toEqual([]);
    const a = inlineScriptHashes('<script>var a=1</script>');
    const b = inlineScriptHashes('<script>var a=2</script>');
    expect(a).toHaveLength(1);
    expect(a).not.toEqual(b);
  });
});

describe('policy (D-019)', () => {
  const csp = directives(buildCsp(["'sha256-abc='"]));

  it('allows only same-origin scripts plus the hashed theme script', () => {
    expect(csp['script-src']).toEqual(["'self'", "'sha256-abc='"]);
  });

  it('allows only same-origin styles, fonts and connections, and forbids framing', () => {
    expect(csp['default-src']).toEqual(["'self'"]);
    expect(csp['style-src']).toEqual(["'self'"]);
    expect(csp['font-src']).toEqual(["'self'"]);
    expect(csp['connect-src']).toEqual(["'self'"]);
    expect(csp['img-src']).toEqual(["'self'", 'data:']);
    expect(csp['frame-ancestors']).toEqual(["'none'"]);
    expect(csp['base-uri']).toEqual(["'none'"]);
    expect(csp['object-src']).toEqual(["'none'"]);
  });

  it('never allows unsafe-inline or unsafe-eval', () => {
    expect(buildCsp(["'sha256-abc='"])).not.toMatch(/unsafe/);
  });

  it('is written as one nginx add_header directive that applies to every status', () => {
    expect(nginxCspSnippet("default-src 'self'")).toContain(
      `add_header Content-Security-Policy "default-src 'self'" always;`,
    );
    expect(() => nginxCspSnippet('x"y')).toThrow();
  });
});

describe('nginx wiring', () => {
  it('web/Dockerfile copies the generated snippet where nginx.conf includes it', () => {
    const dockerfile = read('Dockerfile');
    expect(dockerfile).toContain(`COPY --from=build /app/${CSP_SNIPPET_FILE} ${NGINX_CSP_PATH}`);
  });

  it('nginx.conf includes the CSP in the SPA location (every HTML page)', () => {
    const conf = read('nginx.conf');
    const spa = /location \/ \{([\s\S]*?)\n {2}\}/.exec(conf)?.[1] ?? '';
    expect(spa).toContain(`include ${NGINX_CSP_PATH};`);
  });

  it('vite.config.ts runs the plugin', () => {
    expect(read('vite.config.ts')).toMatch(/plugins: \[react\(\), themeCsp\(\)\]/);
  });

  it("fonts are never inlined as data: URIs, which font-src 'self' blocks (RT-6)", () => {
    expect(read('vite.config.ts')).toMatch(
      /assetsInlineLimit: \(file\) => \(\/\\\.\(woff2\?\|ttf\|otf\)\$\/\.test\(file\) \? false : undefined\)/,
    );
  });

  it('an over-long deep link gets the app (EC-2), not nginx’s bare 414 page', () => {
    expect(read('nginx.conf')).toMatch(/^\s*error_page 414 \/index\.html;$/m);
  });
});

describe('GitHub Pages CSP meta tag (D-055)', () => {
  const csp = buildCsp(["'sha256-abc='"]);

  it('keeps every directive except frame-ancestors, which a meta policy ignores', () => {
    const d = directives(pagesCsp(csp));
    expect(d['frame-ancestors']).toBeUndefined();
    expect(d['script-src']).toEqual(["'self'", "'sha256-abc='"]);
    expect(d['default-src']).toEqual(["'self'"]);
    expect(d['style-src']).toEqual(["'self'"]);
  });

  it('puts the tag first in <head>, before the inline theme script', () => {
    const html = withCspMeta('<html><head>\n<script>x</script></head></html>', csp);
    const meta = html.indexOf('http-equiv="Content-Security-Policy"');
    expect(meta).toBeGreaterThan(-1);
    expect(meta).toBeLessThan(html.indexOf('<script>'));
  });
});
