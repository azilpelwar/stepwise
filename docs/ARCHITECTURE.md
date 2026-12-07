# Architecture

## Data model

Seeded from `content/` at startup (CT-5); the database is a read cache of the content files, never edited by users.

```mermaid
erDiagram
  patterns ||--o{ problems : groups
  problems ||--|{ approaches : has
  problems ||--|{ examples : has
  approaches ||--|{ snippets : has
  patterns {
    text slug PK
    text name "NOT NULL"
    text description "NOT NULL"
    int sort_order "UNIQUE NOT NULL"
  }
  problems {
    int id PK "generated always as identity"
    text slug "UNIQUE NOT NULL, CHECK ~ '^[a-z0-9-]+$'"
    int lc_number "UNIQUE NOT NULL, CHECK > 0"
    text title "NOT NULL"
    text difficulty "CHECK in (easy, medium, hard)"
    text pattern_slug FK "-> patterns.slug ON DELETE RESTRICT, indexed"
    int sort_order "NOT NULL"
    text summary "CHECK char_length <= 600"
    text hint "CHECK char_length <= 160"
    jsonb io "NOT NULL"
    text watch_out "NULL, CHECK char_length <= 140"
    text_arr constraints "NOT NULL"
    text leetcode_url "NOT NULL"
    text content_hash "NOT NULL"
    timestamptz updated_at "NOT NULL default now()"
  }
  approaches {
    int id PK
    int problem_id FK "-> problems.id ON DELETE CASCADE"
    text key "CHECK ~ '^[a-z0-9-]+$', UNIQUE (problem_id, key)"
    text name "NOT NULL"
    bool is_default "partial UNIQUE (problem_id) WHERE is_default"
    text insight "CHECK char_length <= 220"
    text time "NOT NULL"
    text space "NOT NULL"
    text time_why "NOT NULL"
    text space_why "NOT NULL"
    int sort_order "UNIQUE (problem_id, sort_order)"
  }
  snippets {
    int id PK
    int approach_id FK "-> approaches.id ON DELETE CASCADE"
    text language "CHECK in (python, javascript, typescript), UNIQUE (approach_id, language)"
    jsonb lines "NOT NULL (also holds helpers/definitions blocks)"
    text_arr step_keys "NOT NULL"
    text source_hash "NOT NULL"
  }
  examples {
    int id PK
    int problem_id FK "-> problems.id ON DELETE CASCADE"
    int idx "CHECK between 1 and 3, UNIQUE (problem_id, idx)"
    text label "NOT NULL"
    jsonb input "NOT NULL"
    jsonb expected "NOT NULL"
    jsonb scenario "NOT NULL"
  }
  content_state {
    int id PK "always 1"
    text content_hash "hash of the whole content tree"
    timestamptz seeded_at
  }
```

"Exactly one default approach per problem" and "exactly 3 examples" are enforced by the content validator before
the transaction and checked again by a query inside it (a partial unique index guarantees at most one default).

## Components

```mermaid
flowchart LR
  B[Browser] -->|:8080| N[nginx web container]
  N -->|static SPA| B
  N -->|/api/* unchanged| A[Fastify app :3000]
  A --> D[(Postgres 16)]
  C[content/ files] -->|validate + tokenize + upsert at startup| A
```

- **app** (`src/`): `server.ts` runs migrations, then the seeder (`src/content/`: zod validation of
  `content/**`, marker stripping and tokenizing of snippets, content hash, one-transaction upsert under
  `pg_advisory_xact_lock`, delete of removed problems), then listens. `/health` answers 503 until seeding is done.
  Read routes live in `src/modules/catalog/` (routes → service → repo), with ETag/304 handling in a plugin.
- **web** (`web/`): React SPA. `src/viz/engine/` holds the pure visualization engine (frame types, zod schemas
  for every panel state, trace and explainer invariant checks, player reducer, timing). `src/viz/primitives/`
  holds one React component per primitive (VS-10–VS-26) plus the effect overlay (`fly`, `link`, `fold`).
  `src/viz/problems/<slug>/` holds `explainer.ts`, `<approach>.trace.ts`, `reference.ts`, `inputs.ts` (limits,
  validator with the §9 messages, seeded random valid input generator), one code-split chunk per problem (NFR-1).
- **verifier** (`verifier/`): Docker image (Python 3.12, Node 22, TypeScript 5) that runs every
  `content/problems/*/tests.json` case against every approach in all three languages (EN-23). `make verify`.

## Request lifecycle

nginx → Fastify (request id, rate limit, route schema validation of `:slug`) → service (reads, ETag) → repo
(parameterized SQL) → JSON; errors go through one error handler producing `{ error, message }`.

## Concurrency

The API is read-only. The only write is seeding; two app instances starting together serialize on a Postgres
advisory lock, and the second sees the stored content hash and skips the re-seed.
