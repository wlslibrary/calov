[Editorial handbook](README.md) / Review 3

# Review 3 · Volumes I–III

**19 December 2026 · Reader 0.6.0 · Private review**

Review 3 connects the printed indexes and errata to passages in both reading
panes. It adds notes on doubtful readings, screens Scripture links, and makes
related discussions easier to find across volumes. The Latin and English TEI
files in all three volumes have the same SHA-256 digests as in the Review 2
receipts for [I](volume-01-review-2.json), [II](volume-02-review-2.json)
and [III](volume-03-review-2.json).
The new annotations belong to the reader data and review tables. The
[series builder](../../publisher/review3.py) checks the previous revision and
rejects changes to the aligned texts, original readings, line references and
passage identifiers during this pass.

**All 22,206 English blocks remain drafts.** No block has editorial approval.
These checks do not establish that the transcription is complete, that every
verse has been identified, or that every link expresses Calov's own position.
The systematic review of the entire transcription against the scans is still
open. The private review grants no image distribution rights.

## Where to start in the editorial copy

The following notes describe the original Review 3 research copies. Prepare the [separate reading edition and editor workspace](editor.md) before publication. Task prompts move to the dashboard. Keep the original review copies private for comparison.

- Open **About → English glossary**. Select a term to see it in its argument.
  Compare the question, any reported position and Calov's reply.
- In a printed index or the errata, follow a marked reference in Latin or
  English. Check the scan at each end. A link can lead to the matching
  heading even when the index gives a different numeral.
- Expand **Editorial review** on a page with notes. For an uncertain Bible
  citation compare the wording, nearby references and translation note.
- In **Index**, open an entry marked **Across volumes**. For example,
  *scientia media* links the question in II, printed p. 516, to providence
  in III, printed p. 1152. The hosted reader opens one representative
  passage per other volume. Standalone copies display the references.
  Search results and passage counts remain local to the selected volume.

## Coverage and exceptions

A **leaf** is a one-based position in the export, including the provider
notice. The printed page label and the provider's scan number can differ
from it. A position without a transcription may have handwriting, stamps
or other evidence.

| Measure | I | II | III | Series |
| --- | ---: | ---: | ---: | ---: |
| Export positions | 1,346 | 726 | 1,294 | 3,366 |
| Lines in the deposited transcription | 52,899 | 24,927 | 49,565 | 127,391 |
| Leaves with text after supplements | 1,331 | 714 | 1,283 | 3,328 |
| Aligned Latin and English blocks | 8,896 | 5,217 | 8,093 | 22,206 |
| Question headings linked from the index | 107 | 75 | 73 | 255 |
| Of these, differing page labels | 6 | 3 | 5 | 14 |
| Printer's corrections linked | 38 | 108 | 0 | 146 |
| Latin locator links | 3,612 | 2,674 | 307 | 6,593 |
| Corresponding English links | 3,611 | 2,673 | 307 | 6,591 |
| Additional English cues left unlinked | 56 | 10 | 0 | 66 |
| Scripture occurrences withheld | 82 | 94 | 88 | 264 |
| Doubtful word divisions | 25 | 11 | 5 | 41 |
| Export regions without their own reading | 4 | 0 | 1 | 5 |
| Image-only leaves described | 15 | 12 | 11 | 38 |
| Contextual glossary entries | 18 | 18 | 15 | 51 |
| Local authority records with parallels | 670 | 697 | 872 | 2,239 |
| Outgoing links to other volumes | 931 | 958 | 1,133 | 3,022 |

The question and erratum links are included in the locator totals. The
following comparisons show the **index numeral → page of the proposed
question heading**. These 14 differences concern questions only. Other
index references have their own discrepancies.

| Volume | Proposed comparisons |
| --- | --- |
| I | 92 → 62, 126 → 125, 315 → 325, 637 → 673, 739 → 736, 930 → 934 |
| II | 134 → 154, 367 → 366, 605 → 603 |
| III | 298 → 198, 277 → 227, 575 → 525, 758 → 778, 1103 → 1203 |

### Findings to take to the scans

- **[Volume I](volume-01.md).** Two leaves bear 42. The wording of the
  question about *scientia* on index leaf 1271 identifies leaf 91.
  On leaf 925, compare the missing catchword *do* below *mo-* with the next
  leaf. Three other empty regions overlap existing readings. Review all 38
  instructions in the errata columns on leaf 1340, including the page cue
  for 366 that crosses a column break.
- **[Volume II](volume-02.md).** Compare another copy at the breaks after
  leaves 549 and 634. The catchwords complete *seductos* and *humanae* but
  the following text suggests possible gaps of unknown extent. Check the
  1,082 supplied blocks on leaves 678–720, including the 108 corrections on 720.
  The printed line indication and the proposed line in the transcription
  can differ.
- **[Volume III](volume-03.md).** On 746 the catchword *tium* completes
  *ter-* and 747 begins *nec*. The supplied *in* on 978 remains provisional.
  Review this cue and the 237 supplied index blocks on 1276–1289. The
  earlier record of nine index discrepancies covers more than the five
  question discrepancies above. No erratum instructions are registered.

The body retains its readings. A printer's instruction, a proposed
destination and an editorial emendation are three separate decisions.

### Links and identities

Two Latin links lack a safe English counterpart. In I on leaf 1330, the
English describes councils where a pattern suggested page 11. In II on
674, the numeral 3 after page 38 may number an item in a list. Both Latin
links carry warnings. The additional 66 English cues lack matching links
and are recorded separately. Every linked question and erratum has an
English anchor.

The Scripture screen withheld 127 occurrences beyond the chapter limits,
21 involving a possible difference in numbering, six where a verse marker
may have been read as Roman five, and 110 on contextual grounds. These
264 occurrences include the four already questioned in III. The [chapter
limits](../../editions/calov-systema/review-3/scripture-bounds.json) compare
four SIL tables. They do not convert between numbering systems. The reader
keeps the printed form and any proposed comparison. An authority with no
remaining active occurrence stays in the evidence record and drops out of
the live list.

The series concordance groups 138 concepts, 84 persons and 767 exact
Scripture loci shared by at least two volumes. An explicit register
associates local identifiers and permitted label variants. A shared surname
alone cannot establish identity. A Scripture match requires the same scheme,
book and closed endpoints. The count for a heading is the number of distinct
passages carrying an active annotation, including topic assignments. One
passage can have several annotations.

The [lexicon notes](../../editions/calov-systema/review-3/lexicon.md)
describe the register and four wording checks. The 41 records for further
authority review include ambiguous names, duplicate headings and Scripture
labels without enough structured evidence. The wording checks are prompts
to compare the drafts in context. They do not justify global replacements.

## Preserve the witness

Retain the deposited TEI, metadata, METS, PAGE XML, JPEGs, first-image
provider notices and original export ZIPs where available. The SHA-256
inventories for [I](volume-01.sha256), [II](volume-02.sha256) and
[III](volume-03.sha256) cover 6,741 files. Paths are relative to each
document's outer directory. Volume II is nested inside I's outer directory
and has its own inventory.

All 3,366 JPEGs agree with their METS MD5 values. All 3,366 deposited PAGE
XML files differ from their historic METS MD5 values. In the separate
PAGE-to-TEI comparison, all 127,391 original lines agree in identifier,
sequence and text after whitespace normalization and selection of the
printed abbreviation where applicable. This agreement leaves the byte
differences unexplained. Compare original archives and export history before
drawing conclusions about their cause. Keep the old checksums and the
independent inventories.

A hosted text rebuild can succeed without local JPEGs. That result says
nothing about the recoverability of the missing images. Before any removal
from GitHub, preserve a separate recoverable copy, restore it to the exact
paths, verify the complete inventories and rehearse the full build and image
recovery paths. Retain previous release receipts and objects for rollback.
Any change to the repository holdings or history requires a separate decision.

## Rebuild and verify

Start in the repository root with Python 3.11 or newer. The deposit audits
for II and III also need Pillow. Use Node.js 22 or newer for the reader
checks. The series build uses local inputs and saved responses. It makes
no network requests or new AI calls.

Run the source audits on the intact exports. The first command returns
status 1 for the known PAGE exception. Inspect its output separately.
Expect no structural or text findings, 1,346 JPEG matches and 1,346 PAGE
differences. Stop on any new discrepancy or unreadable input.

```sh
python3 docs/edition/examples/check-package.py sources/Systema-Locorum-Theologicorum-Vol-1-De-N_3926004
```

The next two auditors include the recorded PAGE exception in their
expectations. The inventory check verifies current bytes and image order.
It does not repeat the line comparison.

```sh
python3 docs/edition/examples/check-volume-02.py
python3 docs/edition/examples/check-volume-03.py
python3 publisher/r3_inventory.py
python3 -m unittest discover -s tests -p 'test_r3_*.py'
node tests/reader-panes.cjs
python3 publisher/review3.py
```

The last command creates `build-private/review-3/`, including standalone
readers. Choose a fresh output directory for each run. Inside the checkout
only `build-private/` may hold generated editions. These are alternative
builds for a hosted reader.

```sh
python3 publisher/review3.py --site-only --out build-private/review-3-site
python3 publisher/review3.py --site-only --text-only --out build-private/review-3-text
```

`--site-only` skips the interactive standalone copies. It still verifies the
original images unless paired with `--text-only`. That option permits absent
JPEGs only. It takes their expected digests from the stored inventories and
checks any images present. Inspect each volume's `verified` and
`missingImages` in `release.json`. Require zero missing images for a full
preservation check. Do not treat a partial or empty inventory as a successful
full check.

### Inspect the private output

| Location under the output directory | What to inspect |
| --- | --- |
| `release.json` | Source commits, revisions, inventory results, alignment and TEI hashes, English status, counts and table sizes |
| `vNN/site/manifest.json` | Build inputs and hashes of the generated site assets for this revision |
| `vNN/volume-data.json`, `volume-report.json`, `volume-review.json`, `volume-semantics.jsonld` | Reading data, conversion findings, decision evidence and semantic export in the volume directory |
| `vNN/tables/parallel.csv`, `notes.csv`, `verification.csv` | Aligned text, translation notes and any supplied material awaiting verification |
| `vNN/tables/question-links.csv`, `errata.csv`, `english-locators.csv` | Index evidence, printer's instructions, proposed destinations and exceptions |
| `vNN/tables/scripture-checks.csv`, `superseded.csv` | Withheld identifications and the underlying occurrence evidence |
| `vNN/tables/word-divisions.csv`, `regions.csv`, `image-only.csv` | Both sides of difficult breaks, overlapping or missing regions and untranscribed scans |
| `series/` | `concordance.csv`, `terminology.csv`, `authority-review.csv` and `translation-checks.csv` |

Review 3 omits empty additional tables. Use the counts in the receipt to
distinguish an empty category from a failed export. Import CSV as UTF-8
text and use passage IDs for comparisons. Keep a dated review copy outside
the build folder. Rebuilding does not read edits to generated files.
Only the intended site assets belong on the protected reader.

### Exercise the built reader

Run the [reader checks](../../tests/review3.cjs) against the output directory.
They use the local HTML and JSON to exercise navigation, bilingual links,
editorial notes and glossaries, and check all cross-volume destinations.
One tested option uses jsdom 26.1.0. Skip the installation step if jsdom is
already available to Node. The install requires access to the npm registry.

```sh
npm install --prefix build-private/test-tools --no-save --ignore-scripts jsdom@26.1.0
NODE_PATH="$PWD/build-private/test-tools/node_modules" node tests/review3.cjs build-private/review-3 --full
```

For an alternate build, replace the directory before `--full`. This option follows every question and erratum in both languages.
Check actual facsimiles, layout and permissions separately in a browser.

## Checklist for each subsequent volume

Use the [intake guide](intake.md) and [translation workflow](volume-ai.md)
first. The paths below use `NN` for the two-digit volume number and
`v04` as an example. They describe inputs to prepare, with no assumption
that Volume IV has been deposited.

1. **Establish the witness.** Record the provider, shelfmark, export, rights
   evidence and source commit. Set the inner image directory in
   `editions/calov-systema/vNN/work.json`. Volume I alone uses the project-level
   `work.json`. Audit the new deposit independently, including line order,
   readings, images, dimensions and empty regions. Document exceptions in
   `docs/edition/volume-NN.md`. Adapt the auditor to the actual layout.
2. **Build the local volume.** Add its conversion and publisher modules,
   headings, supplements, intake and response records. Preserve the original
   reading, document the source of every supplement, flag estimated line
   positions and leave unsupported gaps visible. Cover the entire witness
   with aligned English drafts. Resolve stale packets and pending requests.
   Verify the local edition independently and retain the base receipt in
   `docs/edition/volume-NN-review-2.json` with `revision`, `sourceCommit`
   and `sourceSHA256`. A placeholder hash cannot establish this baseline.
3. **Register the builder.** Append a consecutive entry in
   [series.json](../../editions/calov-systema/review-3/series.json) and update
   the release date and reader version. Record `number`, `roman`, `builder`,
   `leaves`, original `lines`, aligned `blocks`, `questions` and `errata`.
   For example, a module `publisher/volume_four.py` registers as
   `volume_four`. Its `make_data()` must return fresh reader data, Latin TEI
   bytes, English TEI bytes, report and ledger in that order. Review any
   volume-specific assumptions in the converter, `publisher/volume.py`,
   `publisher/review.py`, the reader, source summary and tests. In particular,
   adapt `sourceReview` in `publisher/review3.py` and the supplement notice in
   `reader/app.js` to the actual checksum findings and supplement boundaries.
   The older `review.py --volume` command only recognizes I–III. The series
   builder calls the export function directly.
4. **Pin the deposit.** With the full original files present and the new
   number registered, run `python3 publisher/r3_inventory.py --create 4`
   once for Volume IV. Inspect the new `docs/edition/volume-04.sha256` and
   verify all volumes with `python3 publisher/r3_inventory.py`. Creation
   refuses to overwrite an inventory. Investigate changes before adopting a
   new witness.
5. **Prepare the scan review.** From a completed base build including all
   supplements, run `python3 publisher/r3_divisions.py build-private/v04`.
   Save the output to a new `divisions-v04.json` in
   [the Review 3 directory](../../editions/calov-systema/review-3/).
   Complete the empty assessment, reading, anchor and evidence fields as
   applicable. Inspect both sides of each break, every empty region and
   each image-only leaf. The builder rejects missing evidence and stale
   anchors.
6. **Map the printed references.** In the same directory create
   `questions-vNN.json` with one record per question heading. Pin the index
   block, UTF-16 start, preceding cue, printed locator, target ID, heading
   prefix and page label. Use `new` only for an independently established
   missing link. If uncertain, include the heading details and an
   `unresolved` explanation without a source. Keep individual correction
   records or supply a column map like `errata-v01.json`. Align the English
   spans with the same Latin link IDs. Review reordered, unmarked or
   duplicated numerals and add narrowly evidenced exceptions in
   `publisher/r3_english.py` where warranted.
7. **Review Scripture and terms.** Inspect ambiguous and in-range references
   using scans, context and notes. Add occurrence-specific evidence to
   `scripture-review.json` with mention ID, passage ID, authority ID, exact
   form and proposed comparison. Prepare `vNN/reading-terms.json` in the
   volume inputs. Extend `lexicon.json` only after checking the referents.
   Follow the [series rules](../../editions/calov-systema/review-3/lexicon.md)
   for aliases, pinned examples and English comparisons. The current build
   expects contextual entries and at least one supported parallel per volume.
   If the evidence is genuinely absent, document and test the exception.
8. **Rebuild the entire series.** Extend tests for the new witness. Run the
   checks above and compare each receipt with its baseline. Inspect both
   ends of links, including earlier volumes whose entries gained parallels.
   Test representative questions, errata, withheld citations, notes,
   glossaries and scans in the reader. Verify all new routes and preserve
   the preceding private release before deployment.
9. **Record judgments.** Date and attribute each decision. Keep transcription,
   translation, identification and link decisions separate. Apply accepted
   changes to the versioned source or decision records, preserving the
   deposited witness. If a reading changes, regenerate its dependent drafts,
   offsets, evidence and baseline through a documented revision. Rerun
   the series checks. A passing build creates no editorial approvals.

## Publish privately

Generate the [reading edition and private queue](editor.md) first. Follow the [deployment and rollback procedure](cloudflare.md) only after
the build, reader and editorial checks pass. Record the tested source commit
and deployment privately. Preserve all earlier source deposits, original
images and review receipts. Updating the reader leaves the authorized
reviewer list unchanged.
