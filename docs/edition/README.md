# Editing Abraham Calov’s *Systema locorum theologicorum*

Wisconsin Lutheran Seminary Library · Working guidelines · 18 December 2026

**Edit one volume at a time. Let readers study all twelve as one work.** A reader should be able to find a theological distinction, see who is speaking, compare its use across volumes, check the Latin against the image, and cite exactly the passage examined. Each of those actions should still work after a correction or a change of host.

The [ten-page reader](pilot.md) is ready for local editorial review. [Volume 1](volume-01.md) records the source evidence. Synthetic examples are for testing only.

**Who does what.** People make the initial transcription with Transkribus assistance. AI processes the files and proposes named entities, theological terms, subject assignments, Scripture references and links across passages. The same pass drafts an English translation with a shared glossary and links each translated block to the Latin. Editors review these proposals separately from later corrections to the transcription. The [AI workflow](enrichment.md) records the evidence and decisions.

## Choose a task

| I need to… | Start here |
| --- | --- |
| Build and evaluate the pilot | [Local setup](../../README.md) · [Review guide](pilot.md) |
| Read, translate or review a passage | [English workflow](translation.md) · [English TEI](../../editions/calov-systema/v01/translation.en.xml) |
| Run AI recognition and linking, then review the results | [Enrichment workflow](enrichment.md) · [Model task](../../publisher/annotation-task.md) |
| Inspect the package, identify the witness and select pilot pages | [Volume 1 work sheet](volume-01.md) |
| Export another volume, recover a backup or compare PAGE and TEI | [From Transkribus to the master](intake.md) |
| Design the reader, citation tools, accessible views and About pages | [Reading and citing](reader.md) |
| Find a person, a biblical passage or a concept anywhere in the work | [Searching all twelve volumes](discovery.md) |
| Encode structure, corrections, multilingual text, names and references | [Editorial and TEI practice](encoding.md) |
| Study theological language or publish linked data | [Corpus and ontology](research.md) |
| Build and host the reader or adapt it for another edition | [Platform and hosting](platform.md) |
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
| Now · volume 1 pilot review | Audited sample, TEI profile, page map, static reader, common search index format | Follow a continuous passage across two images, cite it, find a reviewed entity and pass the [cross-volume cases](discovery.md) with test data |
| Volume 1 edition | All available sections and back matter, with explicit gaps, source links, search, About, downloads and a recovery copy | Reconcile the entire inventory, review the rendered structure, record coverage, run the [release checks](releases.md) and restore a prior build |
| Later · transcription review | Evidence-linked AI suggestions and human decisions, followed by a new release | Verify each accepted change against the image and recheck dependent links and readings |
| Expansion | Volumes 2–12, additional languages, linguistic datasets, public vocabulary and other works | Add volumes by configuration. Test real cross-volume queries as soon as two exist. Test a second author before generalizing findings |

A Latin release can proceed independently of English approval, exhaustive tagging, a linguistic model or a completed ontology. A preliminary release must say where its limits lie. Never count unpublished volumes as having no occurrences.

## Responsibility and open decisions

The general editor sets transcription and interpretation policy. A volume editor verifies evidence and records decisions. A data editor maintains identities, mappings and research documentation. A maintainer builds, tests and archives a release. One person may cover several roles. Record the people responsible for each release and invite a second reading of disputed or consequential decisions.

The proposed first host is GitHub Pages. WLS will check Göttingen’s exact requirements and seek permission if needed before publicizing the resource. The [volume 1 work sheet](volume-01.md) covers the existing public image deposit as well as future delivery. Other decisions before publication include the permanent WLS address and its steward, licenses for each WLS output, public credit names and review coverage. The pilot can proceed locally with provisional addresses, test records and links to the holding library. Document changes to this handbook with a dated reason, affected releases and any required migration in the [decision form](forms.md).
