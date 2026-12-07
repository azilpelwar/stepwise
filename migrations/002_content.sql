-- Content tables (SPEC §8.2, docs/ARCHITECTURE.md). The database is a read cache of content/; only the seeder
-- (src/content/seed.ts) writes here, in one transaction under an advisory lock.
-- Unique constraints that a re-seed may temporarily violate while rows are rewritten (pattern sort order,
-- LeetCode number) are DEFERRABLE INITIALLY DEFERRED so they are checked at COMMIT.

CREATE TABLE patterns (
  slug        text PRIMARY KEY CHECK (slug ~ '^[a-z0-9-]+$' AND char_length(slug) <= 80),
  name        text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  description text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 200),
  sort_order  integer NOT NULL CHECK (sort_order > 0),
  CONSTRAINT patterns_sort_order_key UNIQUE (sort_order) DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE problems (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug         text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$' AND char_length(slug) <= 80),
  lc_number    integer NOT NULL CHECK (lc_number > 0),
  title        text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 100),
  difficulty   text NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
  pattern_slug text NOT NULL REFERENCES patterns (slug) ON DELETE RESTRICT,
  sort_order   integer NOT NULL CHECK (sort_order > 0),
  summary      text NOT NULL CHECK (char_length(summary) BETWEEN 1 AND 600),
  hint         text NOT NULL CHECK (char_length(hint) BETWEEN 1 AND 160),
  io           jsonb NOT NULL,
  watch_out    text NULL CHECK (char_length(watch_out) BETWEEN 1 AND 140),
  constraints  text[] NOT NULL,
  leetcode_url text NOT NULL,
  content_hash text NOT NULL,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT problems_lc_number_key UNIQUE (lc_number) DEFERRABLE INITIALLY DEFERRED
);
-- FK index + the catalogue's ORDER BY (pattern order, then sort_order).
CREATE INDEX problems_pattern_slug_sort_idx ON problems (pattern_slug, sort_order);

CREATE TABLE approaches (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  problem_id integer NOT NULL REFERENCES problems (id) ON DELETE CASCADE,
  key        text NOT NULL CHECK (key ~ '^[a-z0-9-]+$' AND char_length(key) <= 40),
  name       text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 40),
  is_default boolean NOT NULL,
  insight    text NOT NULL CHECK (char_length(insight) BETWEEN 1 AND 220),
  time       text NOT NULL,
  space      text NOT NULL,
  time_why   text NOT NULL,
  space_why  text NOT NULL,
  sort_order integer NOT NULL CHECK (sort_order BETWEEN 1 AND 3),
  -- (problem_id, ...) unique indexes also serve as the FK index.
  CONSTRAINT approaches_problem_key_key UNIQUE (problem_id, key),
  CONSTRAINT approaches_problem_sort_key UNIQUE (problem_id, sort_order)
);
-- At most one default per problem; "exactly one" is checked by the seeder before COMMIT.
CREATE UNIQUE INDEX approaches_one_default_idx ON approaches (problem_id) WHERE is_default;

CREATE TABLE snippets (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  approach_id integer NOT NULL REFERENCES approaches (id) ON DELETE CASCADE,
  language    text NOT NULL CHECK (language IN ('python', 'javascript', 'typescript')),
  -- { "lines": [...], "helpers": { "lines": [...] } | null, "definitions": { "lines": [...] } | null }
  lines       jsonb NOT NULL,
  step_keys   text[] NOT NULL,
  source_hash text NOT NULL,
  CONSTRAINT snippets_approach_language_key UNIQUE (approach_id, language)
);

CREATE TABLE examples (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  problem_id integer NOT NULL REFERENCES problems (id) ON DELETE CASCADE,
  idx        integer NOT NULL CHECK (idx BETWEEN 1 AND 3),
  label      text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 60),
  input      jsonb NOT NULL,
  expected   jsonb NOT NULL,
  scenario   jsonb NOT NULL,
  CONSTRAINT examples_problem_idx_key UNIQUE (problem_id, idx)
);

-- One row (id = 1): the hash of the whole seeded content and of patterns.json, used to skip unchanged re-seeds
-- and to build the list ETags.
CREATE TABLE content_state (
  id            integer PRIMARY KEY CHECK (id = 1),
  content_hash  text NOT NULL,
  patterns_hash text NOT NULL,
  seeded_at     timestamptz NOT NULL DEFAULT now()
);
