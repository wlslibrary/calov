[Handbook](README.md) / [AI annotation review](enrichment.md) / Volume I

# Finding people, places, citations and concepts across Volume I

Open **Index** and enter a name or a form from a passage. Try *Lutheri*, *praedestinatione* or *Matt 16:17*. Select a record to inspect the passages. A Scripture match can include a verse within a printed range. **Search** also finds words the index has missed. The number of linked occurrences measures the current annotation coverage. It cannot establish that Calov uses a term only that many times.

## How the candidate links were generated

The [volume matcher](../../publisher/volume_entities.py) combines an AI-curated Latin and Greek vocabulary with deterministic rules for inflections, citations, year markers and index references. It runs locally, with no model or network request. The result is a preliminary set for human review. The original pilot proposals retain their own run identifiers and passage evidence. Additional AI reading of individual passages can identify concepts without explicit terms and propose interpretations. Track that work separately, including its source version and reviewer.

The first full pass, `calov-v01-patterns-001`, scanned 5,036 blocks outside the page furniture. It added 23,018 candidate mentions, 48 proposed subjects of question headings, 3,571 printed index links and 2,256 new index records. These are additions to the pilot before further model proposals and editorial decisions. They describe one build of the volume. Regenerate counts when either the source or rules change.

| Evidence | Matching policy | What needs checking |
| --- | --- | --- |
| Theological terms | Group selected inflections and phrases under an English label. A phrase such as *articulos fidei* gets one control. | Check the sense in context. A form of *fides* may refer to a confession, trust or another sense. Do not infer synonymy from a shared label. |
| Subject of a question | Propose a main treatment on a question heading containing a single recognized concept. | Read the heading, answer and surrounding argument. This rule does not extend a subject to the following paragraphs. Multiple or implicit subjects require interpretation. |
| People, groups, places, events and works | Use particular names, variants, titles and phrases. Year matches require a date marker and stop at 1655. | Check homonyms, shortened forms and attributions. Group labels represent language in the source. Check historical identification before assigning external URIs. |
| Scripture | Require an explicit book, Roman chapter and Arabic verse. Retain the existing local `pilot` numbering scheme. Resolve a pair of consecutive comma-separated verses or an explicit closed dash range. For discontinuous lists or open ranges, link only the first explicit locus unless a prior proposal supplies a more specific interpretation. | Check historical numbering, abbreviation, book identity, scope of following verses and possible misprints. Chapter limits screen obvious errors. There is no verse-by-verse validation. Inspect *ibid.*, omitted books, ditto marks and implicit references separately. |
| Index III | Use original first-level labels from the author index. Unclassified entries appear under **Index heading**. | The index includes councils, groups and books as well as individuals. Identical labels can denote distinct entries. Reconcile them before making identity claims. |
| Printed locators | Match *p.* or *pag.* and separate numbers in comma lists. Link to the first eligible block of the uniquely numbered page. Earlier pilot links can land on an exact passage. | Compare the target with the index wording and scan. The initial pass left 51 ambiguous or unresolved locators unlinked. Do not silently infer a page number from file order. |

## Later interpretation

[Review 2](semantics.md) adds contextual reading, nested phrases, topic evidence and discourse cues. The initial figures above measure only the first pass. Read the current report for the combined totals. Keep a record of misleading forms, both for regression tests and for assessing the limitations of the matcher in another volume.

## Review and repeat

1. Preserve the source text, passage IDs, original spelling and earlier decisions. Create the comparison string separately by folding case, accents and selected ligatures. Recover the exact source range for each visible match. The reader uses UTF-16 code units with an exclusive end. Convert offsets before exporting to a code-point-based annotation system.
2. Each occurrence has a local ID derived from its block, position, form and authority. A changed reading can shift a position. Re-anchor against the original quotation and context before carrying a decision forward. The authority's `terms` list adds one example per spelling. Count mentions from the passage records. Avoid overlapping interactive controls. Retain other interpretations separately.
3. Keep the run, source checksum, code revision and counts with the build. The rules only propose candidates. Review authority identity, occurrence, topical role and printed destination separately. Acceptance of an authority does not accept every additional match. Candidate-only data must stay out of an accepted-only edition.
4. Run `python3 tests/test_volume_entities.py`. Inspect a sample from each section and the four printed indexes. Include Greek, a note, a repeated page number, a title shared by multiple works, a partial citation and a query expected to return no results. Compare a random set of unmarked passages for missed mentions. Record precision, recall and disagreement per category before reporting reliability.
5. For the next volume, verify the author index boundaries, printed numbering, date ceiling, languages, abbreviation inventory and versification. Reuse a stable identity only when the evidence supports the same referent. Keep provisional heading IDs local to this volume.
