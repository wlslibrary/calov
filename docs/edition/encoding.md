[Handbook](README.md) / Editorial practice

# Encode what the text says and how we know

The master is a scholarly reading of an identified printed witness. It preserves significant spellings, punctuation, languages and the reasoning of the work. Use the scan and PAGE for exact layout. Preserve enough physical landmarks to let a reader test every reading. Keep a distinction between what is printed, what a transcriber recorded and what an editor infers.

## What belongs where

| Record | Maintained content |
| --- | --- |
| Immutable capture | ZIP if available, scans, PAGE polygons and lines, METS, Transkribus TEI, metadata, custom tags and recorded versions |
| Volume master | TEI P5 text, divisions, page and line anchors, headings, notes, significant emphasis, languages, documented editorial choices and secure identifications |
| Authorities and separate annotations | Shared identities, variant labels, ambiguous spans, topic assignments, overlapping analyses, argument, claims, tokens, model output, alignment and decisions |
| Generated outputs | Reader HTML, JSON, indexes, public TEI, corpora, print layouts and linked data. Fix errors upstream and rebuild. |

Use a documented TEI customization (ODD), generate a pinned RELAX NG schema and add Schematron checks for local rules. Include core, header, text structure, transcription, names and dates, linking, analysis and any needed figure, table and verse features. Record supported elements, attributes, enumerations, rendering, search behavior and examples. Test future schema changes against older releases. Preserve unexpected source markup in the snapshot and list it in a conversion report. An unmapped element carrying text requires review.

## A volume 1 decision in context

See the [TEI extract](examples/passage.xml) and [source inventory](volume-01.md). On printed page 1 the export uses `ab type="chapter-heading"` for *Caput I*, `section-heading` for *Theoremata Didactica* and `level-1-topic-heading` for a complete definition. Retain the first two in a nested outline. Give the third its own citable paragraph. Link the original marginal *Theologiae definitio* to that paragraph. A separately reviewed annotation can then classify its rhetorical function as a definition and its subject as the nature of theology.

The example retains the source's line IDs and geometry for the definition and uses provisional new passage IDs. It intentionally excerpts the page. No graphic is embedded. Resolve the surface through the page map. A completed master would preserve the other lines, all relevant highlights and an approved image or record reference. The working text follows the export, including its expansions of some printed forms. Check it against the image before describing it as a diplomatic transcription.

## Establish the master

1. **Header.** In `fileDesc` record short and full titles, historical author, digital edition statement, publication, licensing and precise copy description in `sourceDesc`. Use `respStmt` for credited tasks. Document editorial policies, transcription method, recognition and correction tools, language use, reference and classification schemes in `encodingDesc` and `profileDesc`. Maintain `revisionDesc/change` with who, when, scope, reason and a decision link.
2. **Structure.** Distinguish `front`, `body` and `back`. Use nested `div` and `head` for evidenced parts, loci, chapters, sections, questions or separately organized treatments. Preserve printed numbers in `@n`. Use `p`, lists, tables, verse lines, quotations and notes for their actual functions. Link a numbered thesis to its argument. Treat `heading-continued`, `paragraph-continued` and `new-paragraph` as clues. Check syntax, indentation, catchword and context before joining. Record unresolved boundaries.
3. **Page structure.** Keep `pb`, `cb` and `lb` inside a continuing paragraph. Set `pb/@n` to the verified printed label, including a misprint. Leave absent labels unset. Put supplied navigation labels, corrected pagination and duplicates in the map. A page may contain several sections. Use `facsimile/surface/zone` and `@facs` for the physical link. Preserve running heads, signatures, page furniture and catchwords as `fw` where applicable. Do not repeat a catchword in the lexical stream.
4. **Words and scripts.** Keep attested orthography. Where a line divides a word, encode `cogni<lb break="no"/>tionis` after verification. Preserve the original export marker and the printed mark in the evidence record. Retain genuine compound hyphens. Never strip every `¬` or silently expand every ligature. Record any inherited modernization. Replace custom `greek`, `hebrew` and `german` with appropriate `xml:lang` on the semantic element or `foreign` (normally `grc`, `he` or `hbo` when warranted, and `de`, within `la`). Verify accents, final letters, direction and mixed-script punctuation.
5. **Physical cues.** Interpret surviving `hi` and italics in context. Preserve emphasis where significant. A font change alone cannot identify an authority, a quotation or an objection. Record unclear function explicitly. Encode original marginalia as targeted `note` elements with placement. Distinguish authorial, other printed, manuscript and editorial hands where identifiable.
6. **Indexes and supplements.** Map the multiple custom `level-…-index-entry` and `index-entry-level-…` spellings to nested lists with labeled entries and linked references. Reassemble continuations with documented decisions. Preserve printed errata as evidence linked both ways. Inspect every exported `comment`, keeping its enclosed text. Decode literal escape sequences in its attributes only in a derivative. For readings from other copies, identify the witness and cited location, record uncertainty and never attribute a supplement silently to this copy. Use an apparatus if comparing independent readings systematically.

## Decide what changed

| Situation | Editorial action |
| --- | --- |
| The image clearly differs from the transcription | Correct the transcription after human review. Preserve before/after and evidence in revision history. A recognition error is not a printer's error. |
| The printed text itself appears mistaken | Preserve the print. Where defensible, pair `sic` and `corr` inside `choice` with responsibility, rationale and any printed erratum. |
| Abbreviation or alternate regularization | Pair `abbr/expan` or `orig/reg`. Treat proposed expansions as interpretations. Take one branch per display, search or analysis stream. |
| Text faint, missing or restored from another source | Use `unclear` for a tentative reading, `gap` for unrecovered loss, `supplied` with reason, source, responsibility and certainty for a restoration. Keep unresolved alternatives visible. |

Label the default text **Transcription**. A continuous reading rejoins attested line divisions and suppresses furniture. An expanded or regularized reading must name its policy. Give the reader access to printed forms and any editorial intervention.

## Identifiers and annotation policy

Give the work, volume, witness, divisions, citable paragraphs, notes, surfaces and significant anchors stable project-wide IDs and qualify them with the work identifier across projects. Persist an allocation register. In `cal-v1-p000001` the number is assigned once. It never tracks position after editing. Preserve a crosswalk from Transkribus document/page, source region and line IDs to these identifiers. Scope imported IDs such as `facs_50_r_18` by document in external references. Prefix or map them before combining volumes. Keep identifiers separate from headings, printed numbers, filenames and hostnames.

Use inline TEI for a securely read, non-overlapping feature. Store uncertain or overlapping interpretation separately, with a pointer to an exact version, passage and span. The indexer projects inline and separate records into one occurrence table. Give each occurrence one identity and one authoritative location. A regenerated projection must not be counted again.

| Identify | Preserve in the reading | Link or annotate separately |
| --- | --- | --- |
| People and corporate bodies | `persName`, `orgName` or a typed `rs` | Authority ID, aliases, quoted or cited role, alternative identifications |
| Places, events, dates | `placeName`, `eventName` or typed `rs`, `date` | Historical place or event, date bounds, calendar and uncertainty. Do not guess an exact year. |
| Works, citations, quotations | `title`, `ref`, `bibl`, `cit`, `quote` as warranted | Work, edition, precise locator, explicit or inferred source, direct quotation or paraphrase, speaking voice |
| Scripture | `ref type="scripture"` for a printed citation | Book, chapter, verse or range, versification, source form, degree of certainty, function and possible alternate numbering |
| Terminology | `term` for a recognized expression | Lemma, multiword entry, sense in context, shared concept and alternatives |
| Subject or argument | Anchor a passage or sequence of passages | Main treatment, reference, definition, distinction, objection, proof or reply. Allow overlapping subjects and spans without an explicit term. |

Use `@ref`, `@target` or `@ana` as the chosen element allows. Keep a local authority even where GND, VIAF, Wikidata or another external identifier exists. Use `@resp` and `@cert` where supported. For Scripture retain ranges and discontinuous references separately. On 0050, *Matth. XVI.16,17.* may resolve to Matthew 16:16–17. *1.Cor. II.2,6. seqq.* must retain the open ending. Do not manufacture a terminal verse. Record alternate Psalm numbering with the declared mapping. Keep allusions distinct from explicit citations.

## Recognition and review

Use [AI for named entity recognition and linking](enrichment.md) as part of normal processing after human transcription. Supply printed indexes, curated aliases, citation grammars, morphological analysis and surrounding passages as evidence. Perform span detection, identification of the referent and classification of its role as separate tasks. Include ambiguous names and plausible nonmatches in training and evaluation. Route candidates to a reviewer with the image, surrounding paragraph and alternatives. Mark accepted, rejected, deferred or superseded. Keep probability separate from editorial confidence. Publish reviewed links by default with a stated scope. Recheck affected spans whenever text or authority identities change.

Validate every ID, target, page sequence, language, required source and responsibility. Compare the full text before and after transformation by source line, with documented exclusions. Spot-check print, plain text, search and HTML for lost text, doubled choices, wrong order and joined words.

References · [TEI header](https://tei-c.org/release/doc/tei-p5-doc/en/html/HD.html) · [Core elements](https://tei-c.org/release/doc/tei-p5-doc/en/html/CO.html) · [Names and dates](https://tei-c.org/release/doc/tei-p5-doc/en/html/ND.html) · [Stand-off markup](https://tei-c.org/release/doc/tei-p5-doc/en/html/SA.html) · [Customization](https://tei-c.org/release/doc/tei-p5-doc/en/html/USE.html)
