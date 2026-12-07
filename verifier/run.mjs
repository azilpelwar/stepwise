#!/usr/bin/env node
// Run a problem's tests.json against every <approach>.js and <approach>.ts in its folder (EN-23).
//
// Usage: node run.mjs <problem_dir> [<problem_dir> ...]
// Env:   TSC  command used to compile TypeScript (default: "tsc"). It must be TypeScript 5.
// Prints one JSON object per (problem, approach, language) on stdout, same shape as run.py.
//
// JavaScript runs as is in a fresh vm context. TypeScript is compiled per file with --strict (target es2022, module
// commonjs) into a temp dir and the output runs the same way; a tsc error fails that file. LeetCode's ListNode and
// TreeNode are provided unless the file defines its own (a "Definitions" region, EN-20).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';

const CASE_TIMEOUT_MS = 5000;
const MAX_FAILURES_SHOWN = 3;
const TSC = process.env.TSC || 'tsc';

// Evaluated inside each vm context so every object the solution sees or returns belongs to its own realm.
const PRELUDE_LIST = `function ListNode(val, next) {
  this.val = val === undefined ? 0 : val;
  this.next = next === undefined ? null : next;
}`;
const PRELUDE_TREE = `function TreeNode(val, left, right) {
  this.val = val === undefined ? 0 : val;
  this.left = left === undefined ? null : left;
  this.right = right === undefined ? null : right;
}`;
const HARNESS = `
var __verifier = (function () {
  function buildList(arr) {
    var head = null;
    for (var i = (arr || []).length - 1; i >= 0; i--) head = new ListNode(arr[i], head);
    return head;
  }
  function buildTree(arr) {
    if (!arr || arr.length === 0 || arr[0] === null) return null;
    var root = new TreeNode(arr[0]), q = [root], qi = 0, i = 1;
    while (qi < q.length && i < arr.length) {
      var node = q[qi++];
      if (i < arr.length && arr[i] !== null) { node.left = new TreeNode(arr[i]); q.push(node.left); }
      i++;
      if (i < arr.length && arr[i] !== null) { node.right = new TreeNode(arr[i]); q.push(node.right); }
      i++;
    }
    return root;
  }
  function listToArray(node) {
    var out = [];
    while (node !== null && node !== undefined) {
      out.push(node.val); node = node.next;
      if (out.length > 100000) throw new Error('linked list output has a cycle');
    }
    return out;
  }
  function treeToArray(root) {
    if (!root) return [];
    var out = [], q = [root], qi = 0;
    while (qi < q.length) {
      var n = q[qi++];
      if (!n) { out.push(null); continue; }
      out.push(n.val); q.push(n.left || null); q.push(n.right || null);
    }
    while (out.length && out[out.length - 1] === null) out.pop();
    return out;
  }
  function isObj(v) { return v !== null && typeof v === 'object'; }
  function toPlain(v, type) {
    if (type === 'list' || (isObj(v) && 'val' in v && 'next' in v)) return listToArray(v);
    if (type === 'tree' || (isObj(v) && 'val' in v && 'left' in v)) return treeToArray(v);
    if (v === undefined) return null;
    if (v instanceof Set) v = Array.from(v);
    if (Array.isArray(v)) return v.map(function (x) { return toPlain(x, null); });
    if (v instanceof Map) v = Object.fromEntries(v);
    if (isObj(v)) { var o = {}; for (var k in v) o[k] = toPlain(v[k], null); return o; }
    return v;
  }
  return {
    call: function (fn, json, types, outType) {
      var args = JSON.parse(json).map(function (a, i) {
        return types[i] === 'list' ? buildList(a) : types[i] === 'tree' ? buildTree(a) : a;
      });
      return JSON.stringify(toPlain(fn.apply(null, args), outType));
    },
  };
})();`;

// --- tests.json / meta.json (tolerant readers) ----------------------------------------------------------------

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function readTests(dir) {
  const data = readJson(path.join(dir, 'tests.json'));
  if (Array.isArray(data)) return { fn: null, cases: data };
  const defAny = Boolean(data.anyOrder);
  const cases = (data.cases || []).map((c) => ({ anyOrder: defAny, ...c }));
  return { fn: data.function || null, cases };
}

function readMeta(dir) {
  const p = path.join(dir, 'meta.json');
  return fs.existsSync(p) ? readJson(p) : {};
}

function ioTypes(meta) {
  const io = meta.io || {};
  const types = {};
  const inputs = io.inputs || [];
  if (Array.isArray(inputs)) {
    inputs.forEach((inp, i) => {
      if (inp && typeof inp === 'object') types[inp.name ?? `#${i}`] = inp.type;
    });
  } else {
    for (const [name, t] of Object.entries(inputs)) types[name] = t && typeof t === 'object' ? t.type : t;
  }
  const out = io.output;
  return { types, outType: out && typeof out === 'object' ? out.type : out };
}

/** Parameter order from meta.json io.inputs[].name, or null when meta.json does not give it. */
function inputNames(meta) {
  const inputs = meta.io && meta.io.inputs;
  if (Array.isArray(inputs) && inputs.length && inputs.every((i) => i && typeof i === 'object' && 'name' in i)) {
    return inputs.map((i) => i.name);
  }
  return null;
}

function approachKeys(dir, meta) {
  const keys = (meta.approaches || []).filter((a) => a && a.key).map((a) => a.key);
  if (keys.length) return keys;
  const found = new Set();
  for (const name of fs.readdirSync(dir)) {
    if (name.endsWith('.d.ts')) continue;
    const ext = path.extname(name);
    if (['.py', '.js', '.ts'].includes(ext)) found.add(path.basename(name, ext));
  }
  return [...found].sort();
}

// --- comparison ---------------------------------------------------------------------------------------------

function canonical(v) {
  if (Array.isArray(v)) {
    return v.map(canonical).sort((a, b) => {
      const x = JSON.stringify(a);
      const y = JSON.stringify(b);
      return x < y ? -1 : x > y ? 1 : 0;
    });
  }
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, canonical(x)]));
  return v;
}

function equal(a, b) {
  if (typeof a === 'number' && typeof b === 'number') {
    // Integers compare exactly; the tolerance is for floats only.
    if (Number.isInteger(a) && Number.isInteger(b)) return a === b;
    return a === b || Math.abs(a - b) <= Math.max(1e-6, 1e-9 * Math.abs(b));
  }
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => equal(x, b[i]));
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const ka = Object.keys(a).sort();
    const kb = Object.keys(b).sort();
    return equal(ka, kb) && ka.every((k) => equal(a[k], b[k]));
  }
  return a === b;
}

// --- TypeScript ----------------------------------------------------------------------------------------------

const DTS_LIST = `declare class ListNode {
  val: number;
  next: ListNode | null;
  constructor(val?: number, next?: ListNode | null);
}`;
const DTS_TREE = `declare class TreeNode {
  val: number;
  left: TreeNode | null;
  right: TreeNode | null;
  constructor(val?: number, left?: TreeNode | null, right?: TreeNode | null);
}`;

const definesName = (src, name) =>
  new RegExp(`\\b(class|function|interface)\\s+${name}\\b|\\b(var|let|const)\\s+${name}\\s*=`).test(src);

function stripCommentsAndStrings(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
    .replace(/(["'`])(?:\\.|(?!\1)[^\\])*\1/g, '""');
}

function run(cmd, args, opts) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { ...opts, shell: false });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('error', (err) => resolve({ code: -1, out: String(err) }));
    child.on('close', (code) => resolve({ code, out }));
  });
}

/** Compiles one .ts file with --strict. Returns { js } or { error }. */
async function compileTs(tsPath) {
  const src = fs.readFileSync(tsPath, 'utf8');
  if (/\bany\b/.test(stripCommentsAndStrings(src))) {
    return { error: 'EN-16: TypeScript snippets must not use `any`' };
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'verifier-ts-'));
  try {
    const files = [path.resolve(tsPath)];
    const decls = [];
    if (!definesName(src, 'ListNode')) decls.push(DTS_LIST);
    if (!definesName(src, 'TreeNode')) decls.push(DTS_TREE);
    if (decls.length) {
      fs.writeFileSync(path.join(tmp, 'leetcode.d.ts'), decls.join('\n') + '\n');
      files.push(path.join(tmp, 'leetcode.d.ts'));
    }
    const outDir = path.join(tmp, 'out');
    // Same as `tsc --strict --noEmit false --target es2022 --module commonjs`, plus: no @types from the repo,
    // no emit on error.
    const config = {
      compilerOptions: {
        strict: true,
        noEmit: false,
        noEmitOnError: true,
        target: 'es2022',
        module: 'commonjs',
        lib: ['es2023'],
        types: [],
        outDir,
        rootDir: path.dirname(path.resolve(tsPath)),
      },
      files,
    };
    // rootDir must contain every non-declaration input; the generated .d.ts lives elsewhere but emits nothing.
    fs.writeFileSync(path.join(tmp, 'tsconfig.json'), JSON.stringify(config));
    const [cmd, ...pre] = TSC.split(' ').filter(Boolean);
    const { code, out } = await run(cmd, [...pre, '-p', path.join(tmp, 'tsconfig.json'), '--pretty', 'false']);
    const jsPath = path.join(outDir, path.basename(tsPath, '.ts') + '.js');
    if (code !== 0 || !fs.existsSync(jsPath)) {
      const msg = out.replaceAll(path.dirname(path.resolve(tsPath)) + path.sep, '').trim();
      return { error: `tsc --strict failed: ${msg || `exit ${code}`}` };
    }
    return { js: fs.readFileSync(jsPath, 'utf8') };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// --- running -------------------------------------------------------------------------------------------------

const camel = (n) => n.replace(/_([a-z])/g, (_, c) => c.toUpperCase());

function loadFunction(source, filename, fn) {
  const module = { exports: {} };
  const ctx = vm.createContext({ module, exports: module.exports, console: { log() {}, error() {}, warn() {} } });
  if (!definesName(source, 'ListNode')) vm.runInContext(PRELUDE_LIST, ctx);
  if (!definesName(source, 'TreeNode')) vm.runInContext(PRELUDE_TREE, ctx);
  vm.runInContext(source, ctx, { filename, timeout: CASE_TIMEOUT_MS });
  vm.runInContext(HARNESS, ctx);
  for (const name of [fn, camel(fn)]) {
    const exported = module.exports && module.exports[name];
    if (typeof exported === 'function') return { ctx, func: exported };
    if (!/^[A-Za-z_$][\w$]*$/.test(name)) continue;
    const found = vm.runInContext(`typeof ${name} === 'function' ? ${name} : undefined`, ctx);
    if (typeof found === 'function') return { ctx, func: found };
  }
  throw new Error(`no function ${fn} in ${path.basename(filename)}`);
}

function runCases(base, source, filename, fn, cases, meta) {
  let loaded;
  try {
    loaded = loadFunction(source, filename, fn);
  } catch (err) {
    return { ...base, status: 'error', error: `${err.name || 'Error'}: ${err.message}` };
  }
  const { types, outType } = ioTypes(meta);
  const order = inputNames(meta);
  const result = { ...base };
  cases.forEach((c, idx) => {
    const input = c.input || {};
    const names = order ?? Object.keys(input);
    const argTypes = names.map((n, i) => types[n] ?? types[`#${i}`] ?? null);
    const failure = { case: idx, input, expected: c.expected };
    try {
      const absent = names.filter((n) => !Object.prototype.hasOwnProperty.call(input, n));
      if (absent.length) throw new Error(`input is missing ${absent.join(', ')} (meta.json io.inputs)`);
      loaded.ctx.__fn = loaded.func;
      loaded.ctx.__json = JSON.stringify(names.map((n) => input[n]));
      loaded.ctx.__types = JSON.parse(JSON.stringify(argTypes));
      loaded.ctx.__out = outType ?? null;
      const json = vm.runInContext('__verifier.call(__fn, __json, __types, __out)', loaded.ctx, {
        timeout: CASE_TIMEOUT_MS,
      });
      const got = json === undefined ? null : JSON.parse(json);
      const ok = c.anyOrder ? equal(canonical(got), canonical(c.expected)) : equal(got, c.expected);
      if (ok) {
        result.passed += 1;
        return;
      }
      failure.got = got;
    } catch (err) {
      failure.error = `${err?.name || 'Error'}: ${err?.message ?? String(err)}`;
    }
    result.status = 'fail';
    if (result.failures.length < MAX_FAILURES_SHOWN) result.failures.push(failure);
  });
  return result;
}

async function runApproach(problem, dir, key, lang, fn, cases, meta) {
  const ext = lang === 'javascript' ? '.js' : '.ts';
  const base = {
    problem,
    approach: key,
    lang,
    status: 'pass',
    passed: 0,
    total: cases.length,
    failures: [],
    error: null,
  };
  const file = path.join(dir, key + ext);
  if (!fs.existsSync(file)) return { ...base, status: 'missing', error: `${key}${ext} not found` };
  if (lang === 'javascript') return runCases(base, fs.readFileSync(file, 'utf8'), file, fn, cases, meta);
  const compiled = await compileTs(file);
  if (compiled.error) return { ...base, status: 'tsc-error', error: compiled.error };
  return runCases(base, compiled.js, file.replace(/\.ts$/, '.compiled.js'), fn, cases, meta);
}

async function runProblem(dir) {
  const problem = path.basename(path.resolve(dir));
  const errorRows = (error, total = 0) =>
    ['javascript', 'typescript'].map((lang) => ({
      problem,
      approach: '*',
      lang,
      status: 'error',
      passed: 0,
      total,
      failures: [],
      error,
    }));
  const meta = readMeta(dir);
  let tests;
  try {
    tests = readTests(dir);
  } catch (err) {
    return errorRows(`tests.json: ${err.message}`);
  }
  const fn = tests.fn || meta.function;
  const keys = approachKeys(dir, meta);
  if (!fn || !tests.cases.length || !keys.length) {
    return errorRows(!fn ? 'no function name' : !tests.cases.length ? 'no cases' : 'no approaches', tests.cases.length);
  }
  const jobs = [];
  for (const key of keys) {
    for (const lang of ['javascript', 'typescript'])
      jobs.push(() => runApproach(problem, dir, key, lang, fn, tests.cases, meta));
  }
  return runPool(jobs, Math.max(2, os.cpus().length));
}

async function runPool(jobs, limit) {
  const results = new Array(jobs.length);
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const i = next++;
      results[i] = await jobs[i]();
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, jobs.length) }, worker));
  return results;
}

async function main(argv) {
  if (!argv.length) {
    process.stderr.write('usage: node run.mjs <problem_dir> [...]\n');
    return 2;
  }
  let ok = true;
  for (const dir of argv) {
    for (const r of await runProblem(dir)) {
      ok = ok && r.status === 'pass';
      process.stdout.write(JSON.stringify(r) + '\n');
    }
  }
  return ok ? 0 : 1;
}

process.exitCode = await main(process.argv.slice(2));
