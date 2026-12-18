[Handbook](README.md) / [Source evidence](volume-01.md) / Volume I review build

# Build and inspect Volume I

**18 December 2026 · Latin 0.2.0 · English draft 0.3.0 · Reader 0.4.0 · `calov-v01-review-2`**

This is a private working edition of all 1,346 export positions. The English draft covers every transcribed block, including the headings, margins and page furniture. [Review 2](volume-01-review-2.json) succeeds [Review 1](volume-01-review-1.json) on the protected reader. Keep the previous read-only deployment and its objects available for recovery. Keep the generated copies private. A technical build does not approve a reading, an image use or a public release.

## Build locally

Use Python 3.11 or later, the standard library and a current browser with JavaScript and gzip decompression. Start in the root of the GitHub Desktop checkout. The [publisher](../../publisher/volume.py) checks the exported TEI fingerprint and uses the pilot files and [volume responses](../../editions/calov-systema/v01/volume-ai/) as inputs.

```sh
python3 publisher/volume.py
```

Open `build-private/Calov-Volume-I-Review-2.html`. On macOS, use `open build-private/Calov-Volume-I-Review-2.html`. Keep the Roman **I** to distinguish this reader from the [ten-page pilot](pilot.md), `Calov-Volume-1.html`.

1. Choose **View → Latin and facsimile** or **View → All three**. The review copy includes ten pilot scans and the provider notice when those eleven checked files are present at build time.
2. If other scans do not load from the checkout, use **Scans**. Select the inner directory containing the JPEGs, `Systema-Locorum-Theologicorum-Vol-1-De-N`, within the export in `sources/`. If the browser offers **Choose JPEGs**, select the image files. Choose one copy of this volume. Duplicate filenames are skipped. Access lasts for the session. The reader does not upload the selected files.
3. Use the page number to open the page finder. Compare *leaf 50*, *scan 49* and printed page *1*. Inferred scan numbers carry an asterisk. The [page map](pagination.md) records duplicate and anomalous printed labels. The **With English drafts** filter finds leaves with at least one translated block.
4. Open **About** for the reading data and TEI downloads. Compare the draft with the selected passage before citing. **Search** excludes page furniture. The linked **Index** can miss forms that text search finds.

## Read the report

The following counts describe the complete draft. Consult `build-private/volume-report.json` after each rebuild. Record its full revision with the source commit and site manifest.

| Layer | Scope and limits |
| --- | --- |
| Latin | 52,899 lines in 8,896 blocks on 1,331 text-bearing leaves. The other 15 positions include a modern provider sheet. Check each against the scan before describing it as blank. |
| Reading order | 416 page joins and nine column joins. Review the 25 unresolved cases under `conversion.unresolvedJoins` and check the 1,338 inferred note attachments. |
| Linked index | The [snapshot](volume-01-review-2.json) records 3,004 index entries, 29,436 inline occurrences, 541 nested phrases and 5,137 subject assignments. The 3,574 printed links include proposed destinations. Check the target passage. |
| English | 8,896 draft blocks on 1,331 text-bearing leaves. No English blocks have editorial acceptance. The original 61 pilot blocks have a separate review history. The 794 translator’s notes occur on 586 leaves. |
| Argument | 254 structural anchors, including 107 question headings. The 2,316 cues identify 15 possible functions in the argument. The [semantic guide](semantics.md) explains how they were selected. The provisional vocabulary includes 343 concepts and 221 pairs of related concepts. |
| Review | All 597 translation and linking requests have responses. Evaluate the English and subject links separately. AI review of the underlying transcription remains a later step. |

## Review tables

Run the following after a full draft build. A successful check confirms the source fingerprints, TEI alignment, local destinations and evidence ranges. The check expects complete Volume I coverage. Revise its explicit expectations for a later witness or a release that withholds deferred drafts.

```sh
python3 publisher/review.py
python3 publisher/volume_ai.py verify --out build-private/recheck
python3 publisher/volume_ai.py prepare --out build-private/next-queue
```

The review command also generates `build-private/Calov-Volume-I-English.html`. This script-free reading copy presents the English continuously in export order and keeps the page and passage anchors. Expand printed marginal notes and translator’s notes separately. Use the parallel reader to check the Latin or display the page furniture.

Read `build-private/next-queue/queue.json` for unanswered requests. For this build it is empty. Read `build-private/volume-review.json` for individual decisions still needed. The [AI guide](volume-ai.md) explains how to record a decision. The versioned responses remain the source of the new English. Changes to a generated CSV, HTML or XML file will be lost during a rebuild.

Use `build-private/tables/` for comparison. Import CSV as UTF-8 text so that labels, quotations and identifiers retain their spelling. A leading apostrophe guards cells whose contents could be interpreted as formulas. Use JSON or XML for exact source text. Join by the **Passage** column. A leaf is the one-based export position. A printed label can recur.

| Table | What to check |
| --- | --- |
| `parallel.csv` | One row per Latin block, with its aligned English, translation status, note, source scan and decision fingerprint where applicable |
| `notes.csv` | Translator’s notes with the relevant Latin and English together |
| `questions.csv` | Question headings, including repeated printed numbers |
| `subjects.csv` | Proposed main treatments and references. Check the heading and the Latin evidence, where supplied |
| `occurrences.csv` | Inline and nested terms, names and citations. Nested ranges can share tokens with inline marks |
| `roles.csv` | Argument roles with the Latin words that signaled them |
| `authorities.csv` | Index entries, related concepts, alternate names and coverage totals |
| `locators.csv` | Links from printed references to passage IDs |
| `superseded.csv` | Initial matches withheld after checking context. Exclude these rows from active occurrence totals |

For example, choose **Implicit faith** in the Index. Compare the exact forms in `occurrences.csv` with the passages about the concept in `subjects.csv`. Join both to `parallel.csv` and count each distinct passage once for combined coverage. Use the question heading to locate the argument, then inspect nearby objections, replies and quotations. Report the edition revision and whether you counted occurrences, passages or discussion headings. See [the semantic export](semantics.md) for JSON-LD and the two offset conventions.

## Inspect the browser edition

The same command builds `build-private/site/`. Use `python3 publisher/volume.py --site-only` to refresh only the site and review data. The standalone copy then retains its previous version. Rebuild both before comparing them.

For a local browser test, serve **only** the generated site on the loopback interface.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory build-private/site
```

Open [the interactive reader](http://127.0.0.1:8000/) or [the basic HTML for printed page 1](http://127.0.0.1:8000/read/0050.html). Stop the server with Control-C. The plain local server provides text and downloads. Hosted scan requests require the protected image service. Use the standalone reader for local facsimile comparison.

- `site/index.html` opens at the definition. The browser loads paired Latin and English in groups of 32 export positions. **Index** fetches the authority list. Full text searches and linked passage counts load the remaining volume data before counting.
- `site/read/` supplies 1,346 individually linked HTML pages for basic reading without JavaScript. Filenames follow the export sequence.
- `site/data/<revision-prefix>/` holds Latin and English TEI, the coverage report, index and passage files. `site/manifest.json` records inputs and hashes. Keep `volume-data.json`, the review ledger, pending requests, local scans and credentials outside the served tree.

## Verify the build

After generating the volume, run these checks with Python and Node.js 22 or later.

```sh
python3 tests/test_outline.py
python3 tests/test_latin_volume.py
python3 tests/test_volume_entities.py
python3 tests/test_volume_ai.py
python3 tests/test_semantics.py
python3 tests/test_semantics.py --graph build-private/volume-semantics.jsonld
node tests/volume.cjs
node tests/semantic-reader.cjs build-private/volume-data.json
```

Repeat the [pilot comparison](../../README.md#verify-a-checkout) separately. Test the [reader controls](reader.md#reader-checks-for-every-edition), multilingual text, a leaf without transcription, missing scans, the printed indexes, links to the pilot passages and a failed data request. Compare hashes from two builds with the same inputs. The [source inventory](volume-01.md) records outstanding PAGE XML checksum discrepancies and limits of the image audit.

For browser regression checks, copy the contents of the generated `site/` to a temporary directory. Place `tests/review-browser.html` and the standalone reader beside its `index.html`. Serve that directory on loopback only. Open `review-browser.html` and `review-browser.html?offline`. The second check needs the embedded pilot scans. Keep this test directory separate from any deployment.

Follow the [Cloudflare procedure](cloudflare.md) for separate media checks and protected staging. No build command here provisions storage, changes DNS or publishes content. Keep editorial approval, permission to use the scans, choice of host and the [release decision](releases.md) separate. Any print publication requires its own editorial and rights review.
