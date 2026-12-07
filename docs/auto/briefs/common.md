# Shared brief for every auto-mode worker (read this instead of a long prompt)

Repo /home/user/stepwise, branch auto/20261207-022243. Auto mode: never wait or ask; decide and list decisions in
your reply. Never git add/commit/push. Never touch .claude/, harness/, scripts/, AGENTS.md, CLAUDE.md, SPEC.md,
test/human/, docs/DECISIONS.md, docs/auto/* (the orchestrator owns those). Read CLAUDE.md and AGENTS.md first;
read only the harness rules your task needs.

State: all 13 problems built; red team 763/763; spec audit 182/204 delivered (docs/SPEC-AUDIT.md, gaps via
`./scripts/spec-audit.sh --gaps`). Decisions D-001..D-045 in docs/DECISIONS.md.

Testing policy (from the human): do NOT run `make check`, the full e2e suite, `make visual` or regenerate
screenshots/baselines. Run only the unit/e2e test files for what you change. The orchestrator runs everything once
at the end. Never start a second dev server if one is running; stop any server you start.

Reuse builds: Docker images stepwise-app, stepwise-web, stepwise-verifier exist from current host build output.
Do not rebuild images. `npm ci` inside Docker fails here (B-1). dockerd may need
`nohup dockerd > /tmp/dockerd.log 2>&1 &`; dev db via `make db`.

Write sets are disjoint per worker; stay inside yours.
