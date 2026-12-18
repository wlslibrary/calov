[Handbook](README.md) / [Volume I](volume-build.md) / Semantic analysis

# Explore terms, subjects and the structure of the argument

Use the Index to compare a word, a multiword expression and an extended discussion. For example, *fides* occurs within *fides implicita*. The passage keeps its original link to faith. An additional entry for implicit faith identifies the full phrase in the index. The two results can refer to a single stretch of text. Use the argument role filter to compare a disputed question with the replies, proofs or inferences in that discussion. A reply can quote another writer. Consult the surrounding text before assigning it to Calov.

The [semantic pass](../../publisher/semantics.py) operates on the Latin reading after the [initial matcher](volume-entities.md) and the [AI responses](volume-ai.md). Its run identifier is **calov-v01-semantics-001**. All additions are proposals for review. A generated link cannot approve an earlier link. The transcription, printed question numbers, source marks, prior identifiers and AI request hashes remain unchanged.

## How to read the evidence

| Field | Evidence | Limits |
| --- | --- | --- |
| `mentions` | An explicit Latin or Greek form with exact reading offsets. | A proposed form can have other senses or referents. Historical group names retain the source's polemical setting. |
| `phrases` | A more specific collocation encloses a shorter linked term. The Index searches both ranges. | Keep the longer range out of inline controls. Never count overlapping spans as independent word tokens. |
| `topics` | Individually assigned subjects of headings and additional treatments where the same concept is explicitly attested within its discussion. | A topic expresses subject matter. Read the passage to determine the speaker and position. Prior proposals and their original classifications remain available. |
| `scope` | A pointer to the heading that governs a body block. A heading points to itself. | Nearest heading only. Margins, front matter, indexes and page furniture receive no inferred discourse role. |
| `discourse` | Exact words or opening fragments that signal a role. Multiple signals can belong to one block. | A cue can occur inside quoted or contested speech. Absence of a signal cannot demonstrate absence of the role. |
| `related` | Symmetrical cross-references between selected concepts with local authority records. | Association implies neither synonymy nor a doctrinal or hierarchical claim. |

### Headings and local evidence

The reading map identifies 254 structural anchors by passage ID and a fingerprint of the complete heading. They include 102 numbered disputed questions and five further question-shaped headings in the excursus. The two questions numbered XI about the object of theology and the two numbered XXIII on Scripture as norm or judge retain separate anchors. A changed heading stops the build for reconciliation. Split headings and a numbered argument marked as a heading in the export receive specific treatment. The map preserves reading order across page breaks.

The roles are rubric, question, thesis, definition, distinction, classification, application, argument, objection, reply, proof, inference, concession, reported speech and conclusion. For instance, *obiicit* can signal an objection while *obiectum* names an object. *Resp.* near a citation of a work titled *Responsio* can be bibliographic. The patterns screen out several frequent bibliographic uses. *Ergo* and *igitur* mark possible inferences, including in a reported argument. Count distinct blocks, cues or governing questions according to the research question. Report which unit you used.

Only a local term that matches the indexed subject of a non-rubric heading can extend a proposed treatment to another block. Generic matches for theology, religion, Scripture, faith or church cannot by themselves do this. The method intentionally misses implicit discussions and may still include digressions. Review the paired heading and quotation. A curated AI topic on the same concept takes precedence over an additional rule-based topic.

### Check the identities before counting

[Authority proposals](../../editions/calov-systema/v01/authority-groups.json) group duplicate records under a common local ID. Each pairing gives a reason. Readers can search variant labels. Inspect `groupedRecords` and `sourceAuthority` for the earlier identifiers. When two subject assignments now describe one concept on one passage, count the passage once. Inspect `additionalEvidence` for the second proposal and compare both original responses. These groupings assert no external equivalence.

The original matcher could interpret *Augustinus Steuchus* as Augustine of Hippo and *electio Romani Regis* as divine election. The review layer removes these misleading matches from the active index. It preserves the original candidate IDs in `supersededPatterns` and the initial order in `evidenceOrder` for checking earlier requests. Other examples concern the choice of a pontiff, the rejection of a teaching and *fide dignus* in the sense of trustworthy. Check these senses afresh in every volume. Free text remains searchable even where a proposed link is withheld.

## Private research export

The full build writes `build-private/volume-semantics.jsonld` outside the served site. It has a self-contained JSON-LD context. The graph combines the earlier records, the current AI response set and the semantic proposals.

- `skos:Concept` identifies a provisional concept in a local scheme. Related labels are navigational cross-references. Names, works and other authority records have separate types. Raw occurrence strings are evidence rather than automatically accepted alternate labels.
- Each reading block includes the exact underlying text and local passage ID. The position of a mark in the research graph counts Unicode code points in that reading, starting at zero with the end excluded. Browser JSON uses UTF-16 code units. Neither position refers to XML source bytes or the facsimile.
- An `oa:Annotation` links a body to a reading block. Exact ranges have a text quote with neighboring context and a text position selector. Topics without a unique span target the full passage. A printed locator points to the proposed destination block. Run, review status and field distinguish annotation layers.
- The graph uses deterministic local UUID URNs. Reusing an authority ID preserves its local URI. A changed reading revision yields distinct block and annotation URIs. Reconcile versions via passage IDs and quotations. Do not present these local identifiers as publicly resolvable linked data. Establish a managed namespace and review mappings, licensing and access before releasing any ontology.

After the volume build, run these checks.

```sh
python3 tests/test_semantics.py
python3 tests/test_semantics.py --graph build-private/volume-semantics.jsonld
```

The first checks disputed numbering, evidence bounds, repeated runs, false positives and Unicode. The second traverses graph IDs, relationships, target text, selectors and offsets. Neither test assesses theological correctness. Use the review report for counts from this exact build. Sample marked and unmarked passages across genres, reconcile competing identities, and compare rejected proposals against regenerated matches before preparing an accepted edition.

For additional volumes, replace the structural map with one based on that witness. Audit the historical vocabulary, language and spelling variants afresh. Preserve the distinction between a statement, the subject under discussion, a quoted objection, a response and a reported opinion. This pass does not perform part-of-speech tagging, infer a complete argument tree or identify a speaker for every voice.

