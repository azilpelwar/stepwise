// Short load burst (FAILURE-DRILL #6). No SPEC.md latency target for the API; NFR-1 (SPEC.md:666) asks for an
// interactive catalogue in < 2 s, so the API side gets a 200 ms p95 budget here. Needs the raised rate limit (pass 1).
export default async function load({ req, check, skip }) {
  const probe = await req('GET', '/api/patterns');
  const limit = Number(probe.headers.get('x-ratelimit-limit'));
  if (limit && limit < 5000)
    return skip('load burst', `rate limit is ${limit}/min; run in pass 1 (RATE_LIMIT_MAX raised)`);
  const paths = ['/api/problems', '/api/patterns', '/api/problems/two-sum', '/api/problems/nope'];
  const total = 3000;
  const conc = 50;
  const times = [];
  const status = {};
  let next = 0;
  const t0 = performance.now();
  await Promise.all(
    Array.from({ length: conc }, async () => {
      while (next < total) {
        const i = next++;
        const s = performance.now();
        const r = await req('GET', paths[i % paths.length]).catch(() => ({ status: 'err' }));
        times.push(performance.now() - s);
        status[r.status] = (status[r.status] ?? 0) + 1;
      }
    }),
  );
  const secs = (performance.now() - t0) / 1000;
  times.sort((a, b) => a - b);
  const p = (q) => times[Math.min(times.length - 1, Math.floor(q * times.length))].toFixed(1);
  const unexpected = Object.entries(status)
    .filter(([s]) => s !== '200' && s !== '404')
    .reduce((n, [, c]) => n + c, 0);
  console.log(
    `      load: ${total} req, ${conc} concurrent, ${(total / secs).toFixed(0)} req/s, p50 ${p(0.5)} ms, p95 ${p(0.95)} ms, p99 ${p(0.99)} ms, status ${JSON.stringify(status)}`,
  );
  check('load: error rate', unexpected === 0, '0 errors (only 200 / expected 404)', `${unexpected} of ${total}`, 666);
  check('load: p95', Number(p(0.95)) < 200, 'p95 < 200 ms', `${p(0.95)} ms`, 666);
}
