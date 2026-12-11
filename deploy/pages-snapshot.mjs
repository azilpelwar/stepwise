// D-055: save the real API's responses as static files for the GitHub Pages build.
//
//   node deploy/pages-snapshot.mjs http://localhost:3000 web/dist
//
// Reads GET /api/patterns, /api/problems and /api/problems/<id> for every listed problem from a running API (the
// Pages workflow starts it with `docker compose up --build`) and writes <out>/api/patterns.json,
// <out>/api/problems.json and <out>/api/problems/<id>.json, plus <slug>.json for old links (D-057). The web app's
// static build (VITE_STATIC_API=1) reads those files instead of calling an API. Fails on any non-200 answer or an
// empty catalogue, so a broken API never publishes a broken site.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [base, out] = process.argv.slice(2);
if (!base || !out) {
  process.stderr.write('usage: node deploy/pages-snapshot.mjs <api base url> <output dir>\n');
  process.exit(2);
}

async function get(path) {
  const res = await fetch(`${base}/api${path}`, { headers: { accept: 'application/json' } });
  if (res.status !== 200) throw new Error(`GET /api${path} answered ${res.status}`);
  return res.json();
}

async function save(path, body) {
  const file = join(out, 'api', `${path}.json`);
  await mkdir(join(file, '..'), { recursive: true });
  await writeFile(file, JSON.stringify(body));
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const patterns = await get('/patterns');
const problems = await get('/problems');
if (!Array.isArray(patterns) || patterns.length === 0) throw new Error('no patterns');
if (!Array.isArray(problems) || problems.length === 0) throw new Error('no problems');
await save('/patterns', patterns);
await save('/problems', problems);
for (const { id, slug } of problems) {
  if (typeof slug !== 'string' || !SLUG.test(slug)) throw new Error(`unexpected slug ${JSON.stringify(slug)}`);
  if (!Number.isInteger(id) || id < 1) throw new Error(`unexpected id ${JSON.stringify(id)} for ${slug}`);
  // D-057: /p/<id> reads problems/<id>.json; old /p/<slug> links read problems/<slug>.json, then move to /p/<id>.
  const detail = await get(`/problems/${id}`);
  if (detail.slug !== slug) throw new Error(`/problems/${id} answered ${detail.slug}, expected ${slug}`);
  await save(`/problems/${id}`, detail);
  await save(`/problems/${slug}`, detail);
}
process.stdout.write(`saved ${patterns.length} patterns and ${problems.length} problems to ${join(out, 'api')}\n`);
