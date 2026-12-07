// Red team runner (from harness/templates/redteam/run.mjs). One module per area in
// redteam/probes/<area>.mjs: `export default async function (ctx) { ... }`. Start it with redteam/run.sh.
// Usage: node redteam/run.mjs [area ...]   Prints one line per probe and exits 1 on any FAIL.
//   PASS|FAIL  <probe>  expected <x> (SPEC.md:<line>)  got <y>
//   SKIP       <probe>  <why>   (a probe that could not run is reported, never silently dropped or counted as a pass)
import { exec } from 'node:child_process';
import { readdirSync } from 'node:fs';
import http from 'node:http';

const here = new URL('./probes/', import.meta.url);
const ALL = readdirSync(here)
  .filter((f) => f.endsWith('.mjs'))
  .map((f) => f.replace(/\.mjs$/, ''))
  .sort();
const pick = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const HEALTH = process.env.HEALTH_PATH ?? '/health';

const ctx = { BASE, WEB: process.env.WEB_URL ?? '', LOG_CMD: process.env.LOG_CMD ?? '', secrets: [] };
let passes = 0,
  fails = 0,
  skips = 0;

/** Record a probe. `spec` is the SPEC.md line the expectation comes from (never docs/API.md). */
ctx.check = (name, ok, expected, got, spec) => {
  ok ? passes++ : fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  expected ${expected} (SPEC.md:${spec})  got ${got}`);
};
ctx.skip = (name, why) => {
  skips++;
  console.log(`SKIP  ${name}  ${why}`);
};
/** fetch wrapper: JSON body in, { status, headers, text, json } out. `raw` sends a string body as is. */
ctx.req = async (method, path, { body, headers = {}, raw, base = BASE } = {}) => {
  const init = { method, headers: { ...headers } };
  if (raw !== undefined) init.body = raw;
  else if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers['content-type'] ??= 'application/json';
  }
  const res = await fetch(base + path, init);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  return { status: res.status, headers: res.headers, text, json };
};
/** The spec's error shape: FR-57 (SPEC.md:220) `{"error":"<code>","message":"<text>"}`, flat (D-003). */
ctx.errShape = (r) =>
  !!r.json &&
  typeof r.json.error === 'string' &&
  typeof r.json.message === 'string' &&
  Object.keys(r.json).length === 2;
/** Runs a shell command from the env (RESEED_CMD, RESTART_CMD, LOG_CMD); resolves { code, out }. */
ctx.sh = (cmd) =>
  new Promise((resolve) => {
    exec(cmd, { maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) =>
      resolve({ code: err ? (err.code ?? 1) : 0, out: String(stdout) + String(stderr) }),
    );
  });
ctx.env = process.env;
/** Raw HTTP/1.1 request: the path is sent byte for byte (fetch would normalise `..` and `%2e`). */
ctx.raw = (method, path, { headers = {}, base = BASE, body } = {}) =>
  new Promise((resolve) => {
    const u = new URL(base);
    let rq;
    try {
      rq = http.request({ host: u.hostname, port: u.port, method, path, headers }, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {
            /* not JSON */
          }
          resolve({
            status: res.statusCode,
            headers: new Headers(Object.entries(res.headers).map(([k, v]) => [k, String(v)])),
            text,
            json,
          });
        });
      });
    } catch (e) {
      resolve({ status: `err ${e.code ?? e.message}`, headers: new Headers(), text: '', json: null });
      return;
    }
    rq.on('error', (e) =>
      resolve({ status: `err ${e.code ?? e.message}`, headers: new Headers(), text: '', json: null }),
    );
    if (body !== undefined) rq.write(body);
    rq.end();
  });

const health = await fetch(BASE + HEALTH).catch(() => null);
if (!health || health.status !== 200) {
  console.error(`App not reachable at ${BASE}${HEALTH}. Start it first (docker compose up -d --build).`);
  process.exit(2);
}

for (const area of pick) {
  const mod = await import(new URL(`${area}.mjs`, here).href);
  console.log(`\n== ${area}`);
  await mod.default(ctx);
}
console.log(`\n${passes} passed, ${fails} failed, ${skips} skipped`);
process.exit(fails ? 1 : 0);
