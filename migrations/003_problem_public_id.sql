-- Short, stable public problem ids (D-057): /p/<public_id>. The value comes from content/problems/<slug>/meta.json
-- `id` (never derived from order or from the identity column `id`, which a re-seed may change).
-- The content tables are a read cache of content/ (002_content.sql), so they are emptied here and the seeder
-- rewrites every row with its public id at the next startup; that lets the column be NOT NULL from the start.
TRUNCATE problems CASCADE;
DELETE FROM content_state;

ALTER TABLE problems
  ADD COLUMN public_id integer NOT NULL CHECK (public_id BETWEEN 1 AND 9999),
  ADD CONSTRAINT problems_public_id_key UNIQUE (public_id) DEFERRABLE INITIALLY DEFERRED;
