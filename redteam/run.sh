#!/usr/bin/env bash
# Red team suite (/redteam): black-box probes against the running stack. One line per probe; exit 1 on any FAIL.
#
# Two passes, because RATE_LIMIT_MAX (300/min per client) would turn the load burst into 429s:
#   1. everything but the rate limit, with the limit raised on the app container:
#        RATE_LIMIT_MAX=100000 docker compose up -d app    (any way of setting it on the app works)
#        ./redteam/run.sh conformance security headers concurrency load ui
#   2. the rate-limit probes against the default limit (docker-compose.yml, 300/min):
#        docker compose up -d app && ./redteam/run.sh ratelimit
# `make redteam` runs every area in one go (ratelimit SKIPs when the limit is raised; load is short enough for 300/min
# only when run alone, so prefer the two passes above).
#
# Env: BASE_URL (API, default http://localhost:$APP_PORT), WEB_URL (nginx, default http://localhost:$WEB_PORT),
#      COMPOSE (compose command for the re-seed / restart / log probes, default `docker compose`).
set -euo pipefail
cd "$(dirname "$0")/.."
. scripts/harness-env.sh
export BASE_URL="${BASE_URL:-http://localhost:$APP_PORT}"
export WEB_URL="${WEB_URL:-http://localhost:$WEB_PORT}"
export HEALTH_PATH HEALTH_BODY
COMPOSE="${COMPOSE:-docker compose}"
# A second process re-seeds the database while the app serves traffic: mark the stored content stale, then run the
# app's own seeder inside the app container (same code path as startup, CT-5).
SEED_JS="const { pool } = await import('/app/dist/db/pool.js'); const { loadContent } = await import('/app/dist/content/load.js'); const { seedContent } = await import('/app/dist/content/seed.js'); const r = await seedContent(pool, await loadContent('/app/content')); console.log(r.status); await pool.end();"
STALE_SQL="UPDATE content_state SET content_hash = 'stale'; UPDATE problems SET content_hash = 'stale'"
if [ -z "${RESEED_CMD+x}" ]; then
  export RESEED_CMD="$COMPOSE exec -T db psql -q -U app -d app -c \"$STALE_SQL\" && $COMPOSE exec -T app node --input-type=module -e \"$SEED_JS\""
fi
export RESTART_CMD="${RESTART_CMD-$COMPOSE restart app}"
export LOG_CMD="${LOG_CMD-$COMPOSE logs --no-color app}"
exec node redteam/run.mjs "$@"
