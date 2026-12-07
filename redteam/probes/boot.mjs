// Fresh boot, restart and concurrent seeding (FAILURE-DRILL #7). Destructive: wipes the stack's database volume, so
// it runs only with REDTEAM_BOOT=1 (redteam/run.sh pass 3), and always against its own compose project
// (BOOT_COMPOSE, default `docker compose -p stepwise-rt -f docker-compose.yml`), never the default project whose
// volume holds the dev/test database (`make db`). It refuses to run if BOOT_COMPOSE resolves to that project.
// Expectations: NFR-7 "docker compose up --build starts db, app and web from a fresh clone with no manual steps"
// (SPEC.md:672); NFR-8 "GET /health → 200 {"status":"ok"} within 180 seconds" (SPEC.md:673); CT-5 "re-seed only when
// the content hash changes … /health is 200 only after seeding" (SPEC.md:478); FR-56 (SPEC.md:186).
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default async function boot({ check, skip, sh, req, BASE, env }) {
  if (env.REDTEAM_BOOT !== '1') return skip('boot', 'destructive (down -v); set REDTEAM_BOOT=1 to run');
  const C = env.BOOT_COMPOSE || 'docker compose -p stepwise-rt -f docker-compose.yml';
  const project = async (cmd) => {
    try {
      return JSON.parse((await sh(`${cmd} config --format json 2>/dev/null`)).out).name ?? '';
    } catch {
      return '';
    }
  };
  const [bootProject, devProject] = await Promise.all([project(C), project('docker compose')]);
  if (!bootProject || bootProject === devProject) {
    return skip('boot', `compose project "${bootProject || '?'}" is the default one (dev/test db); use -p stepwise-rt`);
  }
  // Extra app processes started by this probe carry this label and are removed in `finally`.
  const LABEL = 'stepwise.redteam=boot';
  const removeExtras = () => sh(`docker ps -aq --filter label=${LABEL} | xargs -r docker rm -f >/dev/null 2>&1`);
  const WEB = env.WEB_URL;
  const HEALTH = env.HEALTH_PATH ?? '/health';
  const BODY = env.HEALTH_BODY ?? '{"status":"ok"}';
  const UP = env.BOOT_UP_ARGS ?? '--build';
  const psql = (sql) => sh(`${C} exec -T db psql -U app -d app -Atc "${sql}"`);
  const waitFor = async (fn, ms) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      if (await fn().catch(() => false)) return (Date.now() - t0) / 1000;
      await sleep(250);
    }
    return null;
  };
  const healthy = async () => {
    const r = await fetch(BASE + HEALTH);
    return r.status === 200 && (await r.text()) === BODY;
  };
  const webUp = async () => (await fetch(WEB + '/')).status === 200;

  // 1. Fresh boot: down -v, then up; time to an exact /health body.
  await sh(`${C} down -v --remove-orphans`);
  const t0 = Date.now();
  const up = sh(`${C} up -d ${UP}`);
  const tHealth = await waitFor(healthy, 180_000);
  const upRes = await up;
  check(
    `fresh boot: /health exact body within 180 s (up ${UP})`,
    tHealth !== null && upRes.code === 0,
    `${BODY} ≤ 180 s`,
    tHealth === null ? `not healthy (up exit ${upRes.code}: ${upRes.out.slice(-120)})` : `${tHealth.toFixed(1)} s`,
    673,
  );
  if (WEB) {
    const tWeb = await waitFor(webUp, 180_000);
    const total = tWeb === null ? null : (Date.now() - t0) / 1000;
    check(
      'fresh boot: web serves / on its port',
      tWeb !== null,
      '200 ≤ 180 s',
      total === null ? 'not up' : `${total.toFixed(1)} s`,
      708,
    );
  }
  const logs = (await sh(`${C} logs --no-color app`)).out;
  const bad = logs.split('\n').filter((l) => /"level":(40|50|60)|Startup failed|Error:|WARN/i.test(l));
  check(
    'fresh boot: no warnings or errors in the app log',
    bad.length === 0,
    '0 lines',
    `${bad.length} ${bad[0]?.slice(0, 100) ?? ''}`,
    672,
  );
  check(
    'fresh boot: content seeded once',
    (logs.match(/"msg":"content seeded"/g) ?? []).length === 1,
    '1 × content seeded',
    (logs.match(/"msg":"content (seeded|skipped)"/g) ?? []).join(','),
    478,
  );
  const list1 = await req('GET', '/api/problems');
  check('fresh boot: 13 problems served', (list1.json ?? []).length === 13, 13, (list1.json ?? []).length, 487);

  // 2. Restart keeps content and does not re-seed (hash unchanged).
  const before = { etag: list1.headers.get('etag'), body: list1.text };
  const tr0 = Date.now();
  const rs = await sh(`${C} restart app`);
  const tBack = await waitFor(healthy, 120_000);
  const list2 = await req('GET', '/api/problems');
  check(
    'restart app: back healthy',
    rs.code === 0 && tBack !== null,
    'healthy',
    tBack === null ? 'not healthy' : `${((Date.now() - tr0) / 1000).toFixed(1)} s after restart`,
    186,
  );
  check(
    'restart app: content identical (body + ETag)',
    list2.text === before.body && list2.headers.get('etag') === before.etag,
    'same body and ETag',
    `same body=${list2.text === before.body} etag ${before.etag} → ${list2.headers.get('etag')}`,
    478,
  );
  const logs2 = (await sh(`${C} logs --no-color --since ${Math.ceil((Date.now() - tr0) / 1000) + 2}s app`)).out;
  check(
    'restart app: re-seed skipped (hash unchanged)',
    /"msg":"content skipped"/.test(logs2) && !/"msg":"content seeded"/.test(logs2),
    'content skipped',
    (logs2.match(/"msg":"content (seeded|skipped)"/g) ?? []).join(',') || 'no seed line',
    478,
  );

  // 3. Concurrent starts on an empty database: four app processes migrate and seed at once; exactly one seeds.
  await sh(`${C} down -v --remove-orphans`);
  const db = await sh(`${C} up -d --wait db`);
  if (db.code) return check('concurrent seed: db up', false, 'db healthy', db.out.slice(-120), 672);
  const extra = 3;
  await removeExtras();
  try {
    const started = await Promise.all([
      sh(`${C} up -d --no-build app`),
      ...Array.from({ length: extra }, (_, k) =>
        sh(`${C} run -d --no-deps --name rt-boot-seed-${k + 1} --label ${LABEL} app`),
      ),
    ]);
    const ids = [
      (await sh(`${C} ps -q app`)).out.trim().split('\n')[0],
      ...started.slice(1).map((r) => /\b[0-9a-f]{64}\b/.exec(r.out)?.[0]),
    ].filter(Boolean);
    const outcome = {};
    await waitFor(async () => {
      for (const id of ids) {
        const l = (await sh(`docker logs ${id} 2>&1`)).out;
        const m = /"msg":"content (seeded|skipped)"/.exec(l)?.[1] ?? (/Startup failed[^\n]*/.exec(l)?.[0] || null);
        if (m) outcome[id] = m;
      }
      return Object.keys(outcome).length === ids.length;
    }, 120_000);
    const vals = ids.map((id) => outcome[id] ?? 'no result');
    check(
      `concurrent seed: ${ids.length} app processes start together, exactly one seeds`,
      ids.length === extra + 1 &&
        vals.filter((v) => v === 'seeded').length === 1 &&
        vals.filter((v) => v === 'skipped').length === extra,
      `1 × seeded, ${extra} × skipped, 0 failed`,
      vals.join(', '),
      478,
    );
    const counts = (
      await psql(
        "SELECT (SELECT count(*) || '/' || count(DISTINCT slug) FROM problems) || ' ' || (SELECT count(*) || '/' || count(DISTINCT name) FROM schema_migrations) || ' ' || (SELECT count(*) FROM approaches) || ' ' || (SELECT count(*) FROM examples)",
      )
    ).out.trim();
    check(
      'concurrent seed: no duplicate rows (problems, migrations)',
      /^13\/13 (\d+)\/\1 \d+ 39$/.test(counts),
      'problems 13/13, migrations n/n, examples 39',
      counts,
      436,
    );
  } finally {
    await removeExtras();
  }
  await sh(`${C} up -d --no-build`);
  const tFinal = await waitFor(healthy, 120_000);
  if (WEB) await waitFor(webUp, 120_000);
  check(
    'stack back up after the boot probes',
    tFinal !== null,
    'healthy',
    tFinal === null ? 'not healthy' : 'healthy',
    186,
  );
}
