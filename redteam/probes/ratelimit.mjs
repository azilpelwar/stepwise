// Rate limit (harness security.md "Abuse"; no SPEC line — the spec says nothing about limits, D-004 keeps them).
// The key must be the real client address, not a value the client chooses: a client that prepends forged
// X-Forwarded-For entries must still be limited. Run against the default limit (pass 2 in run.sh).
export default async function ratelimit({ req, check, skip, sh }) {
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
    // With TRUST_PROXY pinned to nginx, an XFF value from this client no longer names "another client"; the real
    // second clients are the containers below (RT_NET).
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
  // FR-56 (SPEC.md:186): /health answers 200 once seeding is done. A client that used up its API budget (or every
  // visitor behind the host's reverse proxy, NFR-7 SPEC.md:672, who all share one key) must not take health down.
  const health = await req('GET', '/health');
  check('/health after the API limit is used up', health.status === 200, '200', health.status, 186);

  // Real second and third clients: two containers on the compose network, each with its own address. Neither is
  // nginx nor the host proxy, so neither may choose its key with X-Forwarded-For; through nginx each is keyed on its
  // own address. A third container on the host's network stands in for the host's reverse proxy (NFR-7, SPEC.md:672):
  // it reaches nginx from the compose network's gateway, the default HOST_PROXY_CIDR (docker-compose.yml).
  const net = process.env.RT_NET;
  if (!net) return skip('rate limit: other clients', 'RT_NET (compose network) not set; run via redteam/run.sh');
  const label = 'stepwise.redteam=ratelimit';
  const names = ['rt-client-a', 'rt-client-b', 'rt-host-proxy'];
  const cleanup = () => sh(`docker rm -f ${names.join(' ')} >/dev/null 2>&1`);
  // Prints one HTTP status per request. `xff(i)` is a shell expression for the X-Forwarded-For value of request i.
  const loop = (n, url, count, xff) =>
    sh(
      `docker exec ${n} sh -c 'for i in $(seq 1 ${count}); do wget -q -S -O /dev/null ` +
        (xff ? `--header "X-Forwarded-For: ${xff}" ` : '') +
        `${url} 2>&1 | grep -m1 "HTTP/" | awk "{print \\$2}"; done'`,
    );
  const ROTATING = '10.9.$((i/256)).$((i%256)), 203.0.113.$((i%200))';
  const firstLimited = (out) => {
    const st = out.split(/\s+/).filter(Boolean);
    const i = st.indexOf('429');
    return { i, n: st.length, other: st.filter((x) => x !== '200' && x !== '429').length };
  };
  // Fresh visitor addresses per run (198.18.0.0/15, benchmarking range) so an earlier run's buckets don't interfere.
  const rnd = () => `198.18.${Math.floor(Math.random() * 250) + 1}.${Math.floor(Math.random() * 250) + 1}`;
  const v1 = rnd();
  let v2 = rnd();
  while (v2 === v1) v2 = rnd();
  await cleanup();
  try {
    for (const n of names.slice(0, 2)) {
      const r = await sh(`docker run -d --rm --name ${n} --label ${label} --network ${net} busybox sleep 600`);
      if (r.code) return skip('rate limit: other clients', `could not start ${n}: ${r.out.slice(0, 80)}`);
    }

    // Host proxy: one peer (the gateway), many visitors told apart by the X-Forwarded-For it appends.
    const C = process.env.COMPOSE ?? 'docker compose';
    const webId = (await sh(`${C} ps -q web`)).out.trim().split('\n')[0];
    const webIp = webId
      ? (await sh(`docker inspect -f '{{(index .NetworkSettings.Networks "${net}").IPAddress}}' ${webId}`)).out.trim()
      : '';
    const gateway = (await sh(`docker network inspect -f '{{(index .IPAM.Config 0).Gateway}}' ${net}`)).out.trim();
    const cidr = webId ? (await sh(`docker exec ${webId} printenv HOST_PROXY_CIDR`)).out.trim() : '';
    if (!/^\d+\.\d+\.\d+\.\d+$/.test(webIp) || !gateway) {
      skip('rate limit: host proxy', `web container address not found (web=${webIp || 'none'}, gateway=${gateway})`);
    } else if (cidr !== gateway && cidr !== `${gateway}/32`) {
      skip(
        'rate limit: host proxy',
        `HOST_PROXY_CIDR=${cidr || 'unset'} is not the gateway ${gateway}; probe covers the default`,
      );
    } else {
      const r = await sh(`docker run -d --rm --name rt-host-proxy --label ${label} --network host busybox sleep 600`);
      if (r.code) {
        skip('rate limit: host proxy', `could not start rt-host-proxy: ${r.out.slice(0, 80)}`);
      } else {
        const url = `http://${webIp}/api/patterns`;
        // The visitor forged rotating entries; the proxy appended the visitor's real address (v1) on the right.
        const p1 = firstLimited((await loop('rt-host-proxy', url, limit + 5, `10.8.$((i/256)).$((i%256)), ${v1}`)).out);
        check(
          'host proxy (gateway peer, HOST_PROXY_CIDR): visitor v1 with forged left entries limited at exactly the limit',
          p1.i === limit && p1.other === 0,
          `first 429 at request ${limit + 1}, only 200/429`,
          p1.i >= 0
            ? `first 429 at request ${p1.i + 1} of ${p1.n} (${p1.other} other)`
            : `never limited (${p1.n} sent)`,
          672,
        );
        const p2 = firstLimited((await loop('rt-host-proxy', url, 3, v2)).out);
        check(
          'host proxy: visitor v2 (other XFF) has its own bucket',
          p2.i === -1 && p2.n === 3 && p2.other === 0,
          '3 × 200',
          `${p2.n} sent, first 429 at ${p2.i}`,
          672,
        );
        // A peer that is not the host proxy sends the exhausted visitor's address: ignored, keyed on itself.
        const b1 = firstLimited((await loop('rt-client-b', 'http://web/api/patterns', 3, v1)).out);
        check(
          'non-proxy peer forging XFF = v1 (exhausted) via nginx: header ignored',
          b1.i === -1 && b1.n === 3 && b1.other === 0,
          '3 × 200 (own bucket)',
          `${b1.n} sent, first 429 at ${b1.i}`,
          'n/a (security.md Abuse)',
        );
      }
    }

    const a = firstLimited((await loop('rt-client-a', 'http://web/api/patterns', limit + 10, ROTATING)).out);
    check(
      'docker client A via nginx, forged rotating XFF: limited at exactly the limit',
      a.i === limit && a.other === 0,
      `first 429 at request ${limit + 1}, only 200/429`,
      a.i >= 0 ? `first 429 at request ${a.i + 1} of ${a.n}` : `never limited (${a.n} sent)`,
      'n/a (security.md Abuse)',
    );
    const bWeb = firstLimited((await loop('rt-client-b', 'http://web/api/patterns', 3)).out);
    check(
      'docker client B via nginx unaffected by A',
      bWeb.i === -1 && bWeb.n === 3,
      '3 × 200',
      `${bWeb.n} sent, first 429 at ${bWeb.i}`,
      'n/a',
    );
    const bApi = firstLimited((await loop('rt-client-b', 'http://app:3000/api/patterns', 3)).out);
    check(
      'docker client B direct to the API unaffected',
      bApi.i === -1 && bApi.n === 3,
      '3 × 200',
      `${bApi.n} sent, first 429 at ${bApi.i}`,
      'n/a',
    );
    const bForged = firstLimited((await loop('rt-client-b', 'http://app:3000/api/patterns', limit + 10, ROTATING)).out);
    check(
      'docker client B direct to the API (private peer, not nginx), forged XFF: limited',
      bForged.i >= 0 && bForged.i <= limit,
      `429 within ${limit + 1} requests`,
      bForged.i >= 0 ? `429 after ${bForged.i}` : 'never limited',
      'n/a (security.md Abuse)',
    );
  } finally {
    await cleanup();
  }
}
