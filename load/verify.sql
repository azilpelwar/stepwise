-- Invariants after the load run (load/bench.sh runs this inside the bench db container). Each query returns ONLY
-- violating rows; bench.sh fails if any row comes back. The API is read-only, so the main invariant is that the load
-- wrote nothing: the seed's rows are exactly what one seed of a fresh database produces.

\echo == content_state holds exactly one row
SELECT count(*) AS rows FROM content_state HAVING count(*) <> 1;

\echo == nothing was updated or deleted (a read-only API under load, and one seed of an empty database)
SELECT relname, n_tup_upd, n_tup_del
  FROM pg_stat_user_tables
 WHERE relname IN ('patterns', 'problems', 'approaches', 'snippets', 'examples', 'content_state')
   AND (n_tup_upd > 0 OR n_tup_del > 0);

\echo == rows inserted exactly once (inserts = live rows, so no re-seed rewrote anything)
SELECT s.relname, s.n_tup_ins, c.live
  FROM pg_stat_user_tables s
  JOIN LATERAL (
    SELECT CASE s.relname
             WHEN 'patterns' THEN (SELECT count(*) FROM patterns)
             WHEN 'problems' THEN (SELECT count(*) FROM problems)
             WHEN 'approaches' THEN (SELECT count(*) FROM approaches)
             WHEN 'snippets' THEN (SELECT count(*) FROM snippets)
             WHEN 'examples' THEN (SELECT count(*) FROM examples)
             WHEN 'content_state' THEN (SELECT count(*) FROM content_state)
           END AS live
  ) c ON true
 WHERE s.relname IN ('patterns', 'problems', 'approaches', 'snippets', 'examples', 'content_state')
   AND s.n_tup_ins <> c.live;

\echo == no problem rewritten after the seed committed
SELECT p.slug, p.updated_at, cs.seeded_at FROM problems p, content_state cs WHERE p.updated_at > cs.seeded_at;

\echo == every problem has exactly one default approach and 1-3 approaches
SELECT p.slug, count(a.id) AS approaches, count(a.id) FILTER (WHERE a.is_default) AS defaults
  FROM problems p LEFT JOIN approaches a ON a.problem_id = p.id
 GROUP BY p.slug
HAVING count(a.id) NOT BETWEEN 1 AND 3 OR count(a.id) FILTER (WHERE a.is_default) <> 1;

\echo == every problem has examples 1, 2 and 3
SELECT p.slug, array_agg(e.idx ORDER BY e.idx) AS idx
  FROM problems p LEFT JOIN examples e ON e.problem_id = p.id
 GROUP BY p.slug
HAVING array_agg(e.idx ORDER BY e.idx) IS DISTINCT FROM ARRAY[1, 2, 3];

\echo == every approach has its python, javascript and typescript snippet
SELECT p.slug, a.key, array_agg(s.language ORDER BY s.language) AS languages
  FROM approaches a JOIN problems p ON p.id = a.problem_id LEFT JOIN snippets s ON s.approach_id = a.id
 GROUP BY p.slug, a.key
HAVING array_agg(s.language ORDER BY s.language) IS DISTINCT FROM ARRAY['javascript', 'python', 'typescript'];

\echo == no duplicate LeetCode numbers or pattern sort orders (deferred constraints)
SELECT 'lc_number' AS col, lc_number::text AS value, count(*) FROM problems GROUP BY lc_number HAVING count(*) > 1
UNION ALL
SELECT 'pattern sort_order', sort_order::text, count(*) FROM patterns GROUP BY sort_order HAVING count(*) > 1;

\echo == no pattern without problems (the seeder removes unused patterns)
SELECT pa.slug FROM patterns pa WHERE NOT EXISTS (SELECT 1 FROM problems p WHERE p.pattern_slug = pa.slug);
