[Handbook](README.md) / AI enrichment

# From human transcription to a linked edition

**AI processing begins with the exported files.** People produce the initial transcription with Transkribus assistance. Preserve that export unchanged. AI helps turn it into a readable, searchable edition. Use it for named entity recognition (NER), identification, linking, interpretation and subsequent linguistic analysis. Produce the [English draft](translation.md) alongside these activities. A human editor takes responsibility for accepted readings and interpretations. A separate, later [transcription review](releases.md) may propose corrections.

## Assign each task

| Work | Who or what does it | Evidence to keep |
| --- | --- | --- |
| Transcribe and establish the source | Human transcribers using Transkribus | Export, tools, known models, dates, responsible contributors, original text and images |
| Process the files | AI-assisted conversion and deterministic checks | File inventory, hashes, exact line correspondence, proposed page and heading structure, unresolved joins and exceptions |
| Recognize mentions | AI reads continuous passages, margins, indexes and errata in context | Literal spelling, source block, region, occurrence, language where known and proposed type |
| Resolve identities | AI compares aliases, neighboring passages and printed indexes | Local identity, competing interpretations, rationale and source references. Verify external identifiers independently before attaching them. |
| Interpret and link | AI proposes Scripture ranges, theological terms, senses, subject treatments and references between passages | Printed locator, destination, contextual evidence, proposed role and ambiguity |
| Translate | AI drafts English using the same evidence, entity proposals and working glossary | Separate TEI, source fingerprints, block links, uncertainties, version and editor decisions |
| Review | Editor compares each proposal with text and image | Named decision, scope, date, rationale and exact version reviewed |
| Analyze and publish | AI and specialist tools assist editors and researchers | Accepted data, experimental layers, stated coverage, evaluation, linked evidence and a versioned release |

Recognition, identity and theological interpretation can have different answers. Calov’s reference to Augustine on page 227 occurs in a dispute over how to describe his position. An occurrence of *praedestinationis* and a reference to Augustine support two index entries. Neither establishes that Augustine endorsed the position at issue.

## Reproduce the pilot

The [proposal file](../../editions/calov-systema/v01/annotations.json) is the saved output from interactive work with Codex. The [task](../../publisher/annotation-task.md) codifies the instructions used to reconcile the proposals. Rebuilding reuses the recorded results. It does not call an AI service or require a paid model account.

1. Run `python3 publisher/enrich.py prepare` from the repository root. It writes `build-private/annotation-input.json`. The annotation section contains the task, work and volume, snapshot, fingerprints and 42 ordered text blocks. The English section includes the 19 additional blocks of page furniture, its own instructions and a shared glossary. It excludes images, service URLs and account metadata. The input text is the same continuous reading used for search.
2. For a new run, have the AI agent process that packet under its embedded instructions. It should return an annotation batch in `build-private/proposals.json` and a separate English response in `build-private/draft.json` in accordance with the [translation task](../../publisher/translation-task.md). In a continuing project supply the approved local identifiers for comparison. Require a new run identifier, actual agent, date, scope and limitations. Check authorization before sending material to another service. The pilot uses the AI already working with the project. Python handles preparation and validation.
3. Check a returned batch with `python3 publisher/enrich.py verify --proposals build-private/proposals.json --english-draft build-private/draft.json`. For the existing batch just run `python3 publisher/enrich.py verify`. This checks the task, master and ordered reading hashes, exact evidence, occurrence numbers, IDs, range order, cross-reference destinations, review status and decisions. A changed reading requires fresh reconciliation. A passed check establishes that evidence can be located. It cannot establish that the model interpreted it correctly.
4. Inspect `build-private/annotation-review.json` and compare each proposal against the passage, adjacent pages, marginalia, indexes and scan. Use the reader’s **Index**, **Cite** and **About → Reading data**. For a new batch, review its diff in a branch before replacing the tracked proposals. Keep earlier runs in version history. Supply a matching decisions file with `--decisions PATH` when testing another snapshot. Never overwrite decisions to make validation pass.
5. Build the local review edition with `python3 publisher/build.py --offline`. Check exported results and the source image. For a public release candidate use `python3 publisher/build.py --audit --reviewed-only` in a clean checkout. This filters the annotation and translation layers independently. The TEI, including its own provisional structural and reference markup, still requires independent editorial and publication review.

## Make an editorial decision

The [ledger](../../editions/calov-systema/v01/decisions.json) starts as an empty array. Only a designated human reviewer authorizes a decision. Keep the AI batch at `candidate`. For each decision append one object with the following fields.

| Field | Value |
| --- | --- |
| `id`, `sha256` | Copy from the corresponding item in the review queue. The hash binds this proposal to its exact run and input. |
| `status` | `accepted`, `rejected` or `deferred` |
| `reviewer`, `date`, `reason` | Responsible editor, ISO calendar date and an evidence-based explanation |

The pilot decides each grouped authority record with its mentions and topics as one unit. Decide each printed link separately. If the editor agrees with only some occurrences, defer the group, split or revise it in a new batch and review the resulting records. A new run changes the decision hashes. Preserve the prior ledger and compare evidence before carrying any decision forward. Code validates the record. Git review and editorial responsibility establish who authorized it.

**Example.** In Index III, *Abrabanaël de nomine Theologiae p. 2.* points to a passage with *R. Don Ben. Abarbinel*. The editor may accept the page link `abarbinel-page` while deferring `abarbinel`, the proposed identity. The first decision helps readers reach the passage. The second controls whether the two forms contribute to a shared person count.

## Carry this forward

- Anchor the AI layer to a named reading, stable passage, local zone, literal form and occurrence. The publisher derives zero-based start and exclusive end positions, surrounding context and links to line coordinates. The current pilot allows only Basic Multilingual Plane characters in the reading, so JavaScript UTF-16 offsets and Unicode code-point offsets coincide. Introduce an explicit map before processing supplementary characters.
- For full volumes process bounded groups of passages with context on both sides. Assign each occurrence to one owning block. Deduplicate overlaps and reconcile against a shared authority register across all twelve volumes and other works. Keep unknown entities unresolved. Track coverage per layer and distinguish absence from unprocessed material.
- Record a reviewable relation for a definition, a distinction or an attributed claim. Keep voice, quotation, negation, source and modality separate. On page 2 the contrast between *ἀρχέτυπος* and *ἔκτυπος* warrants investigation. A single occurrence cannot establish a universal ontological axiom.
- Extend the same evidence model to lemmatization, part of speech, syntax, discourse, argument and linked open data under the [research plan](research.md). Pilot labels are local candidates. Authority reconciliation, public URIs, linked data publication and evaluation on held-out human annotations remain separate steps.
