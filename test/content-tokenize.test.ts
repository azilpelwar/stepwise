import { describe, expect, it } from 'vitest';
import { lineText, parseSnippet, splitMarker, SnippetError, tokenizeLine } from '../src/content/tokenize.js';

const toks = (language: 'python' | 'javascript' | 'typescript', line: string) =>
  tokenizeLine(language, line).tokens.map((t) => `${t.t}:${t.v}`);

describe('splitMarker (EN-12)', () => {
  it('strips a Python marker and the whitespace before it, recording the keys', () => {
    expect(splitMarker('python', 'need = target - num  #@ compute-need', 'line 1')).toEqual({
      code: 'need = target - num',
      steps: ['compute-need'],
    });
  });

  it('strips a JS/TS marker with several keys', () => {
    expect(splitMarker('javascript', 'for (;;) {  //@ loop, lookup  ', 'line 1')).toEqual({
      code: 'for (;;) {',
      steps: ['loop', 'lookup'],
    });
  });

  it('leaves a line without a marker alone except trailing whitespace', () => {
    expect(splitMarker('python', '    return []   ', 'line 1')).toEqual({ code: '    return []', steps: [] });
  });

  it('does not treat a normal comment as a marker', () => {
    expect(splitMarker('python', 'x = 1  # not a marker', 'line 1').steps).toEqual([]);
    expect(splitMarker('typescript', 'x = 1; // plain', 'line 1').steps).toEqual([]);
  });

  it('rejects an invalid step key', () => {
    expect(() => splitMarker('python', 'x = 1  #@ Init', 'line 3')).toThrow(SnippetError);
    expect(() => splitMarker('python', 'x = 1  #@ Init', 'line 3')).toThrow(/invalid step key "Init"/);
  });

  it('ignores a marker inside a string literal', () => {
    expect(splitMarker('python', 's = "a #@ b"  #@ init', 'line 1')).toEqual({ code: 's = "a #@ b"', steps: ['init'] });
    expect(splitMarker('javascript', "const s = 'x //@ y';", 'line 1')).toEqual({
      code: "const s = 'x //@ y';",
      steps: [],
    });
  });

  it('ignores a marker inside a string continued from an earlier line', () => {
    expect(splitMarker('javascript', '  //@ init`;', 'line 2', { kind: 'template' })).toEqual({
      code: '  //@ init`;',
      steps: [],
    });
    expect(splitMarker('python', '    #@ nope', 'line 2', { kind: 'triple', quote: '"""' }).steps).toEqual([]);
  });

  it('rejects a marker with no code before it', () => {
    expect(() => splitMarker('javascript', '    //@ init', 'line 2')).toThrow(/must follow code/);
  });
});

describe('tokenizeLine (FR-59)', () => {
  it('classifies Python keywords, identifiers, numbers, punctuation and whitespace', () => {
    expect(toks('python', 'for j in range(i + 1, n):')).toEqual([
      'kw:for',
      'ws: ',
      'id:j',
      'ws: ',
      'kw:in',
      'ws: ',
      'id:range',
      'punct:(',
      'id:i',
      'ws: ',
      'punct:+',
      'ws: ',
      'num:1',
      'punct:,',
      'ws: ',
      'id:n',
      'punct:)',
      'punct::',
    ]);
  });

  it('classifies Python strings (with prefixes) and comments', () => {
    expect(toks('python', 's = f\'{a}\' + "b\\"c"  # note')).toEqual([
      'id:s',
      'ws: ',
      'punct:=',
      'ws: ',
      "str:f'{a}'",
      'ws: ',
      'punct:+',
      'ws: ',
      'str:"b\\"c"',
      'ws:  ',
      'com:# note',
    ]);
  });

  it('keeps Python True/None as keywords and self as an identifier', () => {
    expect(toks('python', 'self.x = None or True')).toEqual([
      'id:self',
      'punct:.',
      'id:x',
      'ws: ',
      'punct:=',
      'ws: ',
      'kw:None',
      'ws: ',
      'kw:or',
      'ws: ',
      'kw:True',
    ]);
  });

  it('classifies JavaScript keywords, multi-char operators and template literals', () => {
    expect(toks('javascript', 'if (a[i] + b === `x${y}`) return null;')).toEqual([
      'kw:if',
      'ws: ',
      'punct:(',
      'id:a',
      'punct:[',
      'id:i',
      'punct:]',
      'ws: ',
      'punct:+',
      'ws: ',
      'id:b',
      'ws: ',
      'punct:===',
      'ws: ',
      'str:`x${y}`',
      'punct:)',
      'ws: ',
      'kw:return',
      'ws: ',
      'kw:null',
      'punct:;',
    ]);
  });

  it('classifies TypeScript type keywords and the non-null assertion', () => {
    expect(toks('typescript', 'const m: Map<number, string> = x!;')).toEqual([
      'kw:const',
      'ws: ',
      'id:m',
      'punct::',
      'ws: ',
      'id:Map',
      'punct:<',
      'kw:number',
      'punct:,',
      'ws: ',
      'kw:string',
      'punct:>',
      'ws: ',
      'punct:=',
      'ws: ',
      'id:x',
      'punct:!',
      'punct:;',
    ]);
  });

  it('does not treat TS-only words as keywords in JavaScript', () => {
    expect(toks('javascript', 'number')).toEqual(['id:number']);
  });

  it('classifies numbers: decimals, exponents, hex and BigInt', () => {
    expect(toks('javascript', '1.5e3 0xff 10n')).toEqual(['num:1.5e3', 'ws: ', 'num:0xff', 'ws: ', 'num:10n']);
  });

  it('classifies numbers without a leading or trailing digit: .5 and 1.', () => {
    expect(toks('javascript', 'x = .5 + 1.;')).toEqual([
      'id:x',
      'ws: ',
      'punct:=',
      'ws: ',
      'num:.5',
      'ws: ',
      'punct:+',
      'ws: ',
      'num:1.',
      'punct:;',
    ]);
    expect(toks('python', 'y = 1.e-3')).toEqual(['id:y', 'ws: ', 'punct:=', 'ws: ', 'num:1.e-3']);
  });

  it('classifies Python imaginary numbers (3j, 1.5J) but not a JS-style 10n', () => {
    expect(toks('python', 'z = 3j + 1.5J')).toEqual([
      'id:z',
      'ws: ',
      'punct:=',
      'ws: ',
      'num:3j',
      'ws: ',
      'punct:+',
      'ws: ',
      'num:1.5J',
    ]);
    expect(toks('python', '10n')).not.toContain('num:10n');
  });

  it('keeps member access after an identifier as punctuation, not a number', () => {
    expect(toks('javascript', 'a.b')).toEqual(['id:a', 'punct:.', 'id:b']);
    expect(toks('python', 'x.real')).toEqual(['id:x', 'punct:.', 'id:real']);
  });

  it('keeps JS/TS template literals across lines', () => {
    const a = tokenizeLine('typescript', 'const s = `one');
    expect(a.state).toEqual({ kind: 'template' });
    const mid = tokenizeLine('typescript', '  // not a comment', a.state);
    expect(mid.tokens.map((t) => `${t.t}:${t.v}`)).toEqual(['str:  // not a comment']);
    expect(mid.state).toEqual({ kind: 'template' });
    const b = tokenizeLine('typescript', 'two`; x', mid.state);
    expect(b.tokens.map((t) => `${t.t}:${t.v}`)).toEqual(['str:two`', 'punct:;', 'ws: ', 'id:x']);
    expect(b.state).toEqual({ kind: 'code' });
  });

  it('keeps block comments across lines in JS', () => {
    const a = tokenizeLine('javascript', 'x /* start');
    expect(a.state).toEqual({ kind: 'block-comment' });
    const b = tokenizeLine('javascript', 'end */ y', a.state);
    expect(b.tokens.map((t) => `${t.t}:${t.v}`)).toEqual(['com:end */', 'ws: ', 'id:y']);
  });

  it('keeps Python triple-quoted strings across lines', () => {
    const a = tokenizeLine('python', 'd = """one');
    expect(a.state).toEqual({ kind: 'triple', quote: '"""' });
    const b = tokenizeLine('python', 'two""" + x', a.state);
    expect(b.tokens.map((t) => `${t.t}:${t.v}`)).toEqual(['str:two"""', 'ws: ', 'punct:+', 'ws: ', 'id:x']);
  });

  it('uses only the seven token classes', () => {
    const all = tokenizeLine('typescript', 'let a = [1, "s"]; // c').tokens.map((t) => t.t);
    for (const t of all) expect(['kw', 'num', 'str', 'com', 'id', 'punct', 'ws']).toContain(t);
  });
});

describe('parseSnippet', () => {
  it('round-trips the code text without markers (Python)', () => {
    const src = ['class Solution:', '    def f(self) -> int:', '        x = 1  #@ init', '        return x  #@ return'];
    const { snippet, stepKeys } = parseSnippet('python', src.join('\n') + '\n');
    expect(snippet.lines.map(lineText)).toEqual([
      'class Solution:',
      '    def f(self) -> int:',
      '        x = 1',
      '        return x',
    ]);
    expect(snippet.lines.map((l) => l.steps)).toEqual([[], [], ['init'], ['return']]);
    expect(stepKeys).toEqual(['init', 'return']);
    expect(snippet.helpers).toBeNull();
    expect(snippet.definitions).toBeNull();
  });

  it('moves JS/TS //#region helpers and definitions into their blocks and drops the region lines', () => {
    const src = [
      '//#region definitions',
      'class ListNode {}',
      '//#endregion',
      '//#region helpers',
      'class MinHeap {}  //@ init',
      '//#endregion',
      'function f(): void {  //@ return',
      '}',
    ].join('\r\n');
    const { snippet, stepKeys, regionStepKeys } = parseSnippet('typescript', src);
    expect(snippet.lines.map(lineText)).toEqual(['function f(): void {', '}']);
    expect(snippet.helpers?.lines.map(lineText)).toEqual(['class MinHeap {}']);
    expect(snippet.helpers?.lines[0]?.steps).toEqual(['init']);
    expect(snippet.definitions?.lines.map(lineText)).toEqual(['class ListNode {}']);
    // Region keys stay on their lines but do not count as the file's step keys (EN-14, cross-language check).
    expect(stepKeys).toEqual(['return']);
    expect(regionStepKeys).toEqual(['init']);
  });

  it('collapses Python #region blocks', () => {
    const src =
      '#region definitions\nclass TreeNode:\n    pass\n#endregion\nclass Solution:  #@ init\n    pass  #@ return\n';
    const { snippet } = parseSnippet('python', src);
    expect(snippet.definitions?.lines.map(lineText)).toEqual(['class TreeNode:', '    pass']);
    expect(snippet.lines.map(lineText)).toEqual(['class Solution:', '    pass']);
  });

  it('keeps blank lines inside the code as empty token lists', () => {
    const { snippet } = parseSnippet('javascript', 'a;  //@ init\n\nb;  //@ return\n');
    expect(snippet.lines[1]).toEqual({ tokens: [], steps: [] });
  });

  it('rejects an unclosed region, naming its line', () => {
    expect(() => parseSnippet('python', 'x = 1\n#region helpers\ny = 2\n')).toThrow(/region "helpers" is never closed/);
    try {
      parseSnippet('python', 'x = 1\n#region helpers\ny = 2\n');
    } catch (err) {
      expect((err as SnippetError).field).toBe('line 2');
    }
  });

  it('rejects an unknown region name and a stray endregion', () => {
    expect(() => parseSnippet('javascript', '//#region misc\n//#endregion\nx;')).toThrow(/unknown region "misc"/);
    expect(() => parseSnippet('javascript', 'x;\n//#endregion')).toThrow(/endregion without a matching region/);
  });
});
