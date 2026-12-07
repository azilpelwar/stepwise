import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { lineText, parseSnippet, type CodeLine, type Language } from '../src/content/tokenize.js';

// Marker-parser parity (EN-12/EN-14): the content loader (src/content/tokenize.ts) and the engine checks
// (web/src/viz/engine/snippets.ts) read step markers with the same rules. Both suites run this same table; the web
// side is in web/src/viz/engine/snippets.test.ts.

type Lines = [string, string[]][];
type Case = {
  name: string;
  language: Language;
  source: string;
  expect:
    { error: true } | { main: Lines; helpers: Lines; definitions: Lines; stepKeys: string[]; regionStepKeys: string[] };
};

const table = JSON.parse(
  readFileSync(path.resolve(import.meta.dirname, '../web/src/viz/engine/__fixtures__/snippet-parity.json'), 'utf8'),
) as { cases: Case[] };

const rows = (lines: CodeLine[] | undefined): Lines => (lines ?? []).map((l) => [lineText(l), l.steps]);

describe('step-marker parity table (src/content/tokenize.ts)', () => {
  it.each(table.cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    if ('error' in c.expect) {
      expect(() => parseSnippet(c.language, c.source)).toThrow();
      return;
    }
    const p = parseSnippet(c.language, c.source);
    expect({
      main: rows(p.snippet.lines),
      helpers: rows(p.snippet.helpers?.lines),
      definitions: rows(p.snippet.definitions?.lines),
      stepKeys: p.stepKeys,
      regionStepKeys: p.regionStepKeys,
    }).toEqual(c.expect);
  });
});
