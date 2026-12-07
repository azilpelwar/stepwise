// @vitest-environment node
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SnippetError, parseSnippet, type SnippetLine } from './snippets';

describe('parseSnippet', () => {
  it('reads Python markers, multiple keys and strips them from the code', () => {
    const src = [
      'class Solution:',
      '    def twoSum(self, nums: List[int], target: int) -> List[int]:',
      '        seen = {}  #@ init',
      '        for i, num in enumerate(nums):  #@ loop',
      '            need = target - num  #@ compute-need',
      '            if need in seen:  #@ lookup, found',
      '                return [seen[need], i]  #@ return',
      '',
    ].join('\n');
    const p = parseSnippet(src, 'python');
    expect(p.stepKeys).toEqual(['init', 'loop', 'compute-need', 'lookup', 'found', 'return']);
    expect(p.lines[4]).toEqual({ text: '            need = target - num', steps: ['compute-need'], region: null });
    expect(p.lines[5]?.steps).toEqual(['lookup', 'found']);
    expect(p.lines[0]?.steps).toEqual([]);
    expect(p.code).not.toContain('#@');
    expect(p.lines).toHaveLength(7);
  });

  it('reads JS/TS `//@` markers and ignores `#@` in JS', () => {
    const p = parseSnippet('const a = 1;  //@ init\nconst s = "#@ nope";\nreturn a;  //@ return\n', 'javascript');
    expect(p.stepKeys).toEqual(['init', 'return']);
    expect(p.lines[1]?.text).toBe('const s = "#@ nope";');
  });

  it('only matches markers at the end of a line after whitespace', () => {
    const p = parseSnippet('x = "a#@b"\ny = 1 #@ init\n', 'python');
    expect(p.stepKeys).toEqual(['init']);
    expect(p.lines[0]?.text).toBe('x = "a#@b"');
  });

  it('keeps region keys out of stepKeys and drops region marker lines', () => {
    const src = [
      '//#region helpers',
      'class MinHeap {',
      '  push(x) {  //@ sift',
      '  }',
      '}',
      '//#endregion',
      '//#region definitions',
      'function ListNode(val) {}',
      '//#endregion',
      'let x = 0;  //@ init',
      'return x;  //@ return',
    ].join('\n');
    const p = parseSnippet(src, 'typescript');
    expect(p.stepKeys).toEqual(['init', 'return']);
    expect(p.regionStepKeys).toEqual(['sift']);
    expect(p.lines.map((l) => l.region)).toEqual([
      'helpers',
      'helpers',
      'helpers',
      'helpers',
      'definitions',
      null,
      null,
    ]);
    expect(p.lines[1]?.steps).toEqual(['sift']);
    expect(p.code).not.toContain('region');
  });

  it('handles Python #region and CRLF line endings', () => {
    const p = parseSnippet('#region definitions\nclass TreeNode:  #@ def\n#endregion\nx = 1  #@ init\r\n', 'python');
    expect(p.stepKeys).toEqual(['init']);
    expect(p.regionStepKeys).toEqual(['def']);
  });

  it('rejects malformed keys and unbalanced regions', () => {
    expect(() => parseSnippet('x = 1  #@ Bad_Key', 'python')).toThrow(SnippetError);
    expect(() => parseSnippet('#region helpers\nx = 1', 'python')).toThrow(/not closed/);
    expect(() => parseSnippet('#endregion', 'python')).toThrow(SnippetError);
    expect(() => parseSnippet('#region helpers\n#region helpers\n#endregion', 'python')).toThrow(/nested/);
  });

  it('strips trailing whitespace', () => {
    expect(parseSnippet('x = 1   \n', 'python').lines[0]?.text).toBe('x = 1');
  });
});

// Marker-parser parity: the content loader (src/content/tokenize.ts, test/snippet-parity.test.ts) runs this same
// table, so both parsers agree on keys, rejections, strings and regions.
type ParityLines = [string, string[]][];
type ParityCase = {
  name: string;
  language: 'python' | 'javascript' | 'typescript';
  source: string;
  expect:
    | { error: true }
    | {
        main: ParityLines;
        helpers: ParityLines;
        definitions: ParityLines;
        stepKeys: string[];
        regionStepKeys: string[];
      };
};
const parity = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), '__fixtures__', 'snippet-parity.json'), 'utf8'),
) as { cases: ParityCase[] };

describe('step-marker parity table (web/src/viz/engine/snippets.ts)', () => {
  it.each(parity.cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    if ('error' in c.expect) {
      expect(() => parseSnippet(c.source, c.language)).toThrow(SnippetError);
      return;
    }
    const p = parseSnippet(c.source, c.language);
    const pick = (region: SnippetLine['region']): ParityLines =>
      p.lines.filter((l) => l.region === region).map((l) => [l.text, l.steps]);
    expect({
      main: pick(null),
      helpers: pick('helpers'),
      definitions: pick('definitions'),
      stepKeys: p.stepKeys,
      regionStepKeys: p.regionStepKeys,
    }).toEqual(c.expect);
  });
});
