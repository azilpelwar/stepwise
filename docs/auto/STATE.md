# Auto-mode state

| id | step | command | args | group | status | notes |
|----|------|---------|------|-------|--------|-------|
| S01 | plan | spec-to-plan | | | done | |
| S02 | scaffold | scaffold | | | done | |
| S03 | content API | slice | content-api | w2 | done | |
| S04 | engine | slice | engine | w2 | done | |
| S05 | verifier | slice | verifier | w2 | done | |
| S06 | primitives core | ui-slice | primitives-core | w3 | done | |
| S07 | catalogue screen | ui-slice | catalogue | w3 | done | |
| S08 | Two Sum tracers | slice | problem:two-sum | w4 | done | |
| S09 | about + not found | ui-slice | about | w4 | done | |
| S10 | problem screen | ui-slice | problem | | doing | Two Sum must match the prototype |
| S11 | redteam mid-way | redteam | | | todo | after the core slices |
| S12 | P02 valid parentheses | slice | problem:valid-parentheses | w7 | todo | owns StackView, StringView |
| S13 | P03 stock | slice | problem:best-time-to-buy-and-sell-stock | w7 | todo | owns SeriesView |
| S14 | P05 rotated search | slice | problem:search-in-rotated-sorted-array | w7 | todo | |
| S15 | P06 reverse list | slice | problem:reverse-linked-list | w7 | todo | owns LinkedListView, CallStackView |
| S16 | P10 climbing stairs | slice | problem:climbing-stairs | w7 | todo | owns RecursionTreeView, DPTableView |
| S17 | P04 longest substring | slice | problem:longest-substring-without-repeating-characters | w8 | todo | |
| S18 | P07 invert tree | slice | problem:invert-binary-tree | w8 | todo | owns TreeView, QueueView |
| S19 | P11 LCS | slice | problem:longest-common-subsequence | w8 | todo | |
| S20 | P12 merge intervals | slice | problem:merge-intervals | w8 | todo | owns TimelineView |
| S21 | P13 top k | slice | problem:top-k-frequent-elements | w8 | todo | owns HeapView, BucketView |
| S22 | P08 islands | slice | problem:number-of-islands | w9 | todo | owns GridView |
| S23 | P09 course schedule | slice | problem:course-schedule | w9 | todo | owns GraphView |
| S24 | visual regression + perf | ui-slice | visual-regression | | todo | EN-27, AC-9, NFR-1 |
| S25 | edge cases | edge-cases | | harden-1 | todo | |
| S26 | security audit | security-audit | | harden-1 | todo | |
| S27 | load test | load-test | | | todo | |
| S28 | red team | redteam | | | todo | |
| S29 | spec audit | spec-audit | | | todo | real data; gaps go in REPORT.md |
| S30 | docs | docs | | | todo | + CT-9 docs/design/README.md, CT-10 README |
| S31 | release check | release | | | todo | local only, never push |
