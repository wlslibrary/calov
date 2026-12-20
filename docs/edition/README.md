# Editing Abraham Calov’s *Systema locorum theologicorum*

Wisconsin Lutheran Seminary Library · Working guidelines · 19 December 2026

**Edit one volume at a time. Let readers study all twelve as one work.** A reader should be able to find a theological distinction, see who is speaking, compare its use across volumes, check the Latin against the image, and cite exactly the passage examined. Each of those actions should still work after a correction or a change of host.

**Start with the [reader and dashboard workflow](editor.md) for all volumes.** [Review 3](review-3.md) governs preparation of the private evidence for each intake. The [series record](review-3.json) fixes the checked release. Use the [private hosting instructions](cloudflare.md) to update all volumes together. The individual build notes below document the witnesses and earlier passes.

The [Volume I review build](volume-build.md) covers all 1,346 positions, with an English draft for every transcribed block and provisional links. The [Volume II build](volume-02.md) covers 726 images, with aligned text on 714 leaves. The 43 new leaves of indexes and errata have AI transcriptions from the scans. Human reviewers should check them against the images. The [Volume III build](volume-03.md) covers 1,294 images and includes the 14 leaves of printed index omitted from the transcription. Verify the supplied text and links against the images. The [ten-page pilot](pilot.md) remains available for comparison. [Volume I](volume-01.md) records the source evidence. Synthetic examples are for testing only.

**Who does what.** People make the initial transcription with Transkribus assistance. AI processes the files and proposes named entities, theological terms, subject assignments, Scripture references and links across passages. The same pass drafts an English translation with a shared glossary and links each translated block to the Latin. Editors review these proposals separately from later corrections to the transcription. The [volume AI workflow](volume-ai.md) records evidence and decisions. The [matching guide](volume-entities.md) distinguishes automated candidate selection from passage-by-passage interpretation.

## Choose a task

| I need to… | Start here |
| --- | --- |
| Review decisions, save drafts, publish and check private history | [Dashboard and reading edition](editor.md) · [Deployment](cloudflare.md) |
| Add another volume, rerun the series or inspect open findings | [Review 3 workflow](review-3.md) · [Decision records](../../editions/calov-systema/review-3/) |
| Build and inspect Volume I | [Local setup](../../README.md) · [Outputs and checks](volume-build.md) · [Page map](pagination.md) |
| Build and inspect Volume II | [Raw package, coverage and checks](volume-02.md) · [Build receipt](volume-02-review-2.json) |
| Work on Volume III, including the index of questions | [Source and checks](volume-03.md) · [Build receipt](volume-03-review-2.json) |
| Compare the original ten pages | [Pilot review guide](pilot.md) · [Regression checks](reader.md#reader-checks-for-every-edition) |
| Read, translate or review a passage | [Response and decision records](volume-ai.md) · [Translation policy](translation.md) · [Pilot English TEI](../../editions/calov-systema/v01/translation.en.xml) |
| Run AI recognition and linking, then review the results | [Volume matching](volume-entities.md) · [AI review](volume-ai.md) · [Pilot enrichment](enrichment.md) |
| Inspect the package, identify the witness and select pilot pages | [Volume 1 work sheet](volume-01.md) |
| Export another volume, recover a backup or compare PAGE and TEI | [From Transkribus to the master](intake.md) |
| Design the reader, citation tools, accessible views and About pages | [Reading and citing](reader.md) |
| Find a person, a biblical passage or a concept anywhere in the work | [Searching all twelve volumes](discovery.md) |
| Encode structure, corrections, multilingual text, names and references | [Editorial and TEI practice](encoding.md) |
| Study theological language or publish linked data | [Semantic evidence and graph](semantics.md) · [Corpus and ontology](research.md) |
| Build and host the reader or adapt it for another edition | [Platform design](platform.md) · [Private Cloudflare staging](cloudflare.md) |
| Review a proposed change, release a version or recover an earlier one | [Change and release procedure](releases.md) |
| Record evidence and test the design | [Working forms](forms.md) · [Package checker](examples/check-package.py) · [Synthetic search cases](examples/search-cases.json) · [TEI example](examples/passage.xml) |

## Four commitments

1. **Serve readers first.** Give the argument priority in a legible, continuous Latin text. Preserve access to exact wording, page context and images. Design for simultaneous facsimile, transcription and translation. State which texts exist, how they were made and how much has been checked.
2. **Preserve the evidence.** Keep the export unchanged. Maintain one logical TEI P5 master per volume, with permanent passage identifiers and links back to the printed witness. Record interpretation separately when it can change without changing the transcription.
3. **Make analysis accountable.** Connect forms to senses, concepts, passages and speakers. Show the difference between a reference and a sustained treatment, between a report of an objection and the author's own assertion. Every result needs evidence and a coverage statement.
4. **Make improvement routine.** Version the scholarship, software, annotation sets and delivered files independently and tie them together in each release. A human editor accepts corrections. Future volumes and other works use the same reader and data conventions.

## Order of work

| Stage | Deliverable | Evidence to proceed |
| --- | --- | --- |
| Guidelines | This handbook and examples | Decisions, unverified assumptions and pilot tests can be distinguished |
| Volume I pilot | Audited sample, TEI profile, page map, static reader, common search index format | Follow a continuous passage across two images, cite it, find a reviewed entity and pass the [cross-volume cases](discovery.md) with test data |
| Now · Volume I review | All available sections and back matter, with explicit gaps, source links, search, About, downloads and a recovery copy | Reconcile the entire inventory, review the rendered structure, record coverage, run the [release checks](releases.md) and restore a prior build |
| Later · transcription review | Evidence-linked AI suggestions and human decisions, followed by a new release | Verify each accepted change against the image and recheck dependent links and readings |
| Expansion | Volumes 2–12, additional languages, linguistic datasets, public vocabulary and other works | Add volumes by configuration. Test real cross-volume queries as soon as two exist. Test a second author before generalizing findings |

A Latin release can proceed independently of English approval, exhaustive tagging, a linguistic model or a completed ontology. A preliminary release must say where its limits lie. Never count unpublished volumes as having no occurrences.

## Responsibility and open decisions

The general editor sets transcription and interpretation policy. A volume editor verifies evidence and records decisions. A data editor maintains identities, mappings and research documentation. A maintainer builds, tests and archives a release. One person may cover several roles. Record the people responsible for each release and invite a second reading of disputed or consequential decisions.

WLS selected Cloudflare Workers Static Assets, private R2 and Access for the review site. GitHub retains versioned TEI and code. Committing or building the project does not deploy it. WLS will check Göttingen’s exact requirements and seek permission if needed before publicizing the resource. The [volume 1 work sheet](volume-01.md) covers the existing public image deposit as well as future delivery. Other decisions before publication include the permanent WLS address and its steward, licenses for each WLS output, public credit names and review coverage. The volume can be reviewed locally with provisional addresses and links to the holding library. Document changes to this handbook with a dated reason, affected releases and any required migration in the [decision form](forms.md).
