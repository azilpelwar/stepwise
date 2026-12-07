// Concurrency (FAILURE-DRILL #2, #7): parallel reads, reads during a re-seed by a second process (CT-5 seeds in one
// transaction), and an app restart under traffic. The API is read-only, so the invariants are: every 200 is a complete
// body, one ETag always names one body, no 5xx, and data survives a restart.
import { createHash } from 'node:crypto';

const sha = (t) => createHash('sha256').update(t).digest('hex');

async function hammer(ctx, stopWhen, paths) {
  const seen = { ok: 0, status: {}, etagBodies: {}, bodies: new Set(), partial: 0, errors: 0 };
  let stop = false;
  stopWhen.then(() => (stop = true));
  const worker = async (n) => {
    while (!stop) {
      const path = paths[n % paths.length];
      try {
        const r = await ctx.req('GET', path);
        seen.status[r.status] = (seen.status[r.status] ?? 0) + 1;
        if (r.status === 200) {
          seen.ok++;
          const e = r.headers.get('etag');
          (seen.etagBodies[`${path} ${e}`] ??= new Set()).add(sha(r.text));
          if (path.endsWith('two-sum')) {
            seen.bodies.add(sha(r.text));
            const j = r.json;
            if (
              !j ||
              j.examples?.length !== 3 ||
              !j.approaches?.length ||
              j.approaches.some((a) => !a.snippets?.python?.lines?.length)
            )
              seen.partial++;
          }
        }
      } catch {
        seen.errors++; // connection refused while the app restarts
        await new Promise((res) => setTimeout(res, 50));
      }
    }
  };
  await Promise.all(Array.from({ length: 20 }, (_, i) => worker(i)));
  return seen;
}

export default async function concurrency(ctx) {
  const { req, check, skip, sh, env } = ctx;
  const base = await req('GET', '/api/problems/two-sum');
  const baseHash = sha(base.text);

  // 200 parallel reads of the same resource
  const par = await Promise.all(Array.from({ length: 200 }, () => req('GET', '/api/problems/two-sum')));
  check(
    '200 parallel reads',
    par.every((r) => r.status === 200 && sha(r.text) === baseHash),
    'all 200, identical bodies',
    JSON.stringify(par.reduce((m, r) => ((m[r.status] = (m[r.status] ?? 0) + 1), m), {})),
    185,
  );
  const parList = await Promise.all(
    Array.from({ length: 100 }, (_, i) => req('GET', i % 2 ? '/api/problems' : '/api/patterns')),
  );
  check(
    '100 parallel list reads',
    parList.every((r) => r.status === 200),
    'all 200',
    parList.filter((r) => r.status !== 200).length + ' non-200',
    183,
  );

  // Re-seed by a second process while 20 clients read
  const paths = ['/api/problems/two-sum', '/api/problems', '/api/patterns'];
  if (!env.RESEED_CMD) skip('reads during re-seed', 'RESEED_CMD not set');
  else {
    let result;
    const done = sh(env.RESEED_CMD).then((r) => (result = r));
    const seen = await hammer(
      ctx,
      done.then(() => new Promise((r) => setTimeout(r, 300))),
      paths,
    );
    check(
      're-seed ran',
      result.code === 0 && /seeded/.test(result.out),
      'seeder exit 0, "seeded"',
      `${result.code} ${result.out
        .trim()
        .split('\n')
        .filter((l) => !l.trim().startsWith('at '))
        .slice(-4)
        .join(' | ')
        .slice(0, 400)}`,
      'CT-5',
    );
    check(
      'reads during re-seed: no 5xx',
      Object.keys(seen.status).every((s) => Number(s) < 500),
      'no 5xx',
      JSON.stringify(seen.status),
      185,
    );
    check(
      'reads during re-seed: complete bodies',
      seen.partial === 0 && seen.bodies.size === 1 && seen.bodies.has(baseHash),
      'every two-sum body complete and identical',
      `${seen.partial} partial, ${seen.bodies.size} distinct`,
      185,
    );
    check(
      'one ETag ↔ one body',
      Object.values(seen.etagBodies).every((s) => s.size === 1),
      'each ETag names one body',
      `${Object.values(seen.etagBodies).filter((s) => s.size > 1).length} ETags with >1 body`,
      221,
    );
    const after = await req('GET', '/api/problems/two-sum');
    check(
      'ETag back to content hash after re-seed',
      after.headers.get('etag') === base.headers.get('etag'),
      base.headers.get('etag'),
      after.headers.get('etag'),
      221,
    );
  }

  // Restart under traffic
  if (!env.RESTART_CMD) skip('restart under traffic', 'RESTART_CMD not set');
  else {
    const t0 = Date.now();
    const done = sh(env.RESTART_CMD).then(async () => {
      for (let i = 0; i < 120; i++) {
        const h = await req('GET', '/health').catch(() => null);
        if (h?.status === 200) return;
        await new Promise((r) => setTimeout(r, 500));
      }
    });
    const seen = await hammer(ctx, done, paths);
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    check(
      'restart: no 5xx served',
      Object.keys(seen.status).every((s) => Number(s) < 500),
      'no 5xx (requests during shutdown are served, RT-3)',
      `${JSON.stringify(seen.status)} refused=${seen.errors}`,
      186,
    );
    check('restart: no partial bodies', seen.partial === 0, '0 partial', seen.partial, 185);
    const after = await req('GET', '/api/problems/two-sum');
    check(
      `restart: data survives (back in ${secs}s)`,
      after.status === 200 && sha(after.text) === baseHash,
      'same body',
      after.status,
      186,
    );
  }
}
