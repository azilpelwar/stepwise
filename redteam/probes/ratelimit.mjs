// Rate limit (harness security.md "Abuse"; no SPEC line — the spec says nothing about limits, D-004 keeps them).
// The key must be the real client address, not a value the client chooses: a client that prepends forged
// X-Forwarded-For entries must still be limited. Run against the default limit (pass 2 in run.sh).
export default async function ratelimit({ req, check, skip }) {
  const first = await req('GET', '/api/patterns', { headers: { 'x-forwarded-for': '198.51.100.250' } });
  const limit = Number(first.headers.get('x-ratelimit-limit'));
  if (!limit) return skip('rate limit', 'no x-ratelimit-limit header');
  if (limit > 2000) return skip('rate limit', `limit raised to ${limit}; run pass 2 (default limit) for these probes`);

  // A public client behind proxies (simulated: a public address on the right of the chain) rotating forged entries.
  const burst = async (base, client) => {
    let first429 = null;
    for (let i = 0; i < limit + 10; i++) {
      const forged = `10.${(i >> 16) & 255}.${(i >> 8) & 255}.${i & 255}`;
      const r = await req('GET', '/api/patterns', { base, headers: { 'x-forwarded-for': `${forged}, ${client}` } });
      if (r.status === 429) {
        first429 = { i, r };
        break;
      }
    }
    return first429;
  };
  const direct = await burst(undefined, '203.0.113.7');
  check(
    'forged XFF entries do not reset the limit (API port)',
    !!direct,
    `429 within ${limit + 10} requests`,
    direct ? `429 after ${direct.i}` : 'never limited',
    'n/a (security.md Abuse)',
  );
  if (direct) {
    const r = direct.r;
    check(
      '429 body',
      r.json?.error === 'rate_limited' && typeof r.json?.message === 'string' && Object.keys(r.json).length === 2,
      '{"error":"rate_limited","message":…}',
      r.text,
      220,
    );
    check(
      '429 no-store (D-026)',
      r.headers.get('cache-control') === 'no-store',
      'no-store',
      r.headers.get('cache-control'),
      221,
    );
    check('429 retry-after', !!r.headers.get('retry-after'), 'Retry-After', r.headers.get('retry-after'), 'n/a');
    const other = await req('GET', '/api/patterns', { headers: { 'x-forwarded-for': '203.0.113.99' } });
    check('other clients unaffected', other.status === 200, '200', other.status, 'n/a');
  }
  const web = process.env.WEB_URL;
  if (web) {
    const viaWeb = await burst(web, '203.0.113.8');
    check(
      'forged XFF entries do not reset the limit (via nginx)',
      !!viaWeb,
      `429 within ${limit + 10} requests`,
      viaWeb ? `429 after ${viaWeb.i}` : 'never limited',
      'n/a (security.md Abuse)',
    );
  }
  const health = await req('GET', '/health');
  check('/health after limit', health.status === 200, '200', health.status, 186);
}
