[Handbook](README.md) / Discovery

# Search the entire *Systema*

**The work is the default scope.** Offer all available volumes, a chosen set, this volume, this division and this passage from the same search box. Keep the scope visible. A search started beside a footnote must be able to reach every other volume without retyping. Preserve a separate, deliberate option for comparisons with other works, beginning with Quenstedt.

## A real reader’s question

Where does Calov cite Abraham ibn Ezra, and what is he discussing?

1. Open volume 1, local image 1296, where the third printed index begins. Its entry “Aben Ezra de Messiâ p.149” gives one lead. Keep the entry itself searchable as an index record.
2. Follow printed page 149 to local 0198. The export reads “R. Aben Ezr in Es. LII.13.” near a reference to chapter LIII. The image appears to have a final *a*. Flag that for human review. Keep the source string until adjudication.
3. Compare printed page 150, local 0199, which uses “R. Aben Ezra”. Review the occurrences at 0533 and 0781 as further candidates. A literal search for *Aben Ezra* can miss the shortened string. A confirmed person link unites the references without altering the wording.
4. Filter by person, then by Scripture or subject. Keep the printed index entry, the specific citation, the person to whom a statement is attributed and the surrounding discussion distinct. The index's messianic label alone cannot determine Calov's stance or the topic of every other occurrence.

Do this from **any** entity. Every person, place, event, date or period, work, Scripture locus, theological term, sense and concept gets an identity or an explicitly unresolved entry, plus a stable page listing its evidence across volumes. Support aliases, multilingual labels, chronology where known, related entries, and links back to the exact context. Keep a separate browse path through Calov's printed indexes.

## Say what matched

| Search choice | What qualifies | Counting unit |
| --- | --- | --- |
| Exact form or phrase | Match the selected transcription stream, with visible case and mark options | Matched ranges |
| Spelling variants | A named, reversible search rule such as `æ/ae` or `ſ/s`. Offer `u/v`, `i/j` and accent folding separately. | Unique original ranges, with the actual spelling shown |
| Lemma or multiword term | Reviewed lexical assignments, with explicit opt-in for machine proposals | Linked word or phrase occurrences |
| Entity | A mention linked to the chosen authority ID, including variants and abbreviations | Distinct mention IDs |
| Biblical reference | Exact reference, overlap with a range, or citations within a selected book or chapter under a declared numbering system | Distinct citation occurrences, not one hit per verse |
| Concept, mentioned | Explicit spans linked to that sense or concept | Reviewed mentions |
| Concept, discussed | Assigned passages, even where the term itself never appears | Distinct passages, split by main treatment and passing reference |
| Concept, either | Union of the two preceding modes | Distinct passages with both reasons displayed when applicable |

Show related or narrower concepts only by explicit expansion. List the included IDs and vocabulary version. Offer person **and** topic within the same passage, any/all/exclude filters, date-range overlap, and eventually proximity within a declared number of words. Name the join unit and distinguish co-occurrence from a claim that the person held the view.

## Let the reader examine the distribution

- Return a compact concordance with words before and after the hit, the printed form highlighted, volume, division path, printed page, voice, role, review status, a passage link and an image link. Expand to a paragraph or pin two results from different volumes for comparison. Provide previous/next hit, sort by source order or relevance, and a route back to the same query.
- Provide a table with all twelve rows, raw occurrences, distinct passages, eligible word count, reviewed coverage and an optional rate. Let each row filter the list. For linguistic comparisons use occurrences per 10,000 eligible words in the same stream. For topics use passages discussing the concept per eligible reviewed passages. Never divide a number of subjects by an unrelated word count.
- Start with the Latin argument including embedded quotations. Offer author-only where voice has been annotated. Expose margins, front matter, indexes, errata, other-language text, appended works, translation and editorial notes as separate filters. Explain exclusions and prevent double counting of headings in the outline, repeated navigation text, apparatus alternatives and index pointers.
- Show what is available **for this query**. Text may be complete when person tagging covers only one chapter. Report “0 in reviewed sections”, “partially reviewed”, “unindexed”, “unavailable” and “could not load” distinctly. Do not treat any unknown as a zero. Provide partial totals only with a warning and coverage. A failed shard must be retryable.
- Copy a query link pinned to a corpus release and offer a separate rerun against the latest release. Export UTF-8 CSV for tables and JSON for nested evidence. Include IDs, scope, modes, expansion rules, counts and denominators, coverage, attribution, volume release, corpus snapshot, authority and annotation versions, citation URL, query date and applicable reuse terms. Offer a spreadsheet-safe CSV and preserve exact strings in JSON.

## Acceptance examples

Use [search-cases.json](examples/search-cases.json) in tests only. It represents three synthetic volumes and nine unavailable slots. The counts below describe test data, never findings about the work.

- Searching the body for *fides* yields one literal occurrence, or two including the index. Searching *fide* matches both words regardless of whether someone has tagged them. The reviewed lemma *fides* has three occurrences in two passages.
- For concept `c-act`, two explicit mentions and two discussions yield **three** distinct passages in the union. One passage belongs to both sets. The phrase *Actus credendi* counts as a discussion without containing the word *fides*. Filtering for main treatment leaves one. The unreviewed candidate stays out.
- Report one union passage for test volume 1, two in the covered part of volume 2, zero in reviewed volume 3, and no data for volumes 4–12. A query for Romans 8:2 overlaps the range 8:1–3, but does not exactly equal it.
- Add a new volume and re-run the old release query. Its results and links must remain stable. The new snapshot must discover new matches. Repeat the alias, scope and deduplication tests for every kind of entity, including an unresolved homonym and a multi-verse reference across a chapter boundary.

See [encoding](encoding.md) for what to tag, [research](research.md) for adjudication and [platform](platform.md) for the index design.
