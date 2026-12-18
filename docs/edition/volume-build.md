[Handbook](README.md) / [Source evidence](volume-01.md) / Volume I review build

# Build and inspect Volume I

**18 December 2026 · Latin 0.2.0 · Reader 0.3.0 · `calov-v01-review-1`**

This is a private working edition of all 1,346 export positions. The Latin reading, English drafts, annotations and image delivery have different levels of completion. Keep the generated copies private. A technical build does not approve a reading, an image use or a public release.

## Build locally

Use Python 3.11 or later, the standard library and a current browser with JavaScript and gzip decompression. Start in the root of the GitHub Desktop checkout. The [publisher](../../publisher/volume.py) checks the exported TEI fingerprint and uses the pilot files and [volume responses](../../editions/calov-systema/v01/volume-ai/) as inputs.

```sh
python3 publisher/volume.py
```

Open `build-private/Calov-Volume-I.html`. On macOS, use `open build-private/Calov-Volume-I.html`. Keep the Roman **I** to distinguish this reader from the [ten-page pilot](pilot.md), `Calov-Volume-1.html`.

1. Choose **View → Latin and facsimile** or **View → All three**. The review copy includes ten pilot scans and the provider notice when those eleven checked files are present at build time.
2. If other scans do not load from the checkout, use **Scans**. Select the inner directory containing the JPEGs, `Systema-Locorum-Theologicorum-Vol-1-De-N`, within the export in `sources/`. If the browser offers **Choose JPEGs**, select the image files. Choose one copy of this volume. Duplicate filenames are skipped. Access lasts for the session. The reader does not upload the selected files.
3. Use the page number to open the page finder. Compare *leaf 50*, *scan 49* and printed page *1*. Inferred scan numbers carry an asterisk. The [page map](pagination.md) records duplicate and anomalous printed labels. The **With English drafts** filter finds leaves with at least one translated block.
4. Open **About** for the reading data and TEI downloads. Compare the draft with the selected passage before citing. **Search** excludes page furniture. The linked **Index** can miss forms that text search finds.

## Read the report

The following counts describe the 22-response build. Consult `build-private/volume-report.json` after each rebuild. Record its full revision with the source commit and site manifest.

| Layer | Scope and limits |
| --- | --- |
| Latin | 52,899 lines in 8,896 blocks on 1,331 text-bearing leaves. The other 15 positions include a modern provider sheet. Check each against the scan before describing it as blank. |
| Reading order | 416 page joins and nine column joins. Review the 25 unresolved cases under `conversion.unresolvedJoins` and check the 1,338 inferred note attachments. |
| Linked index | 2,525 entries, 23,497 marked occurrences, 218 subject assignments and 3,574 printed references. These combine the pilot, automated matching and new AI proposals. Check ambiguous headings, senses and targets. |
| English | 431 of 8,896 blocks have draft English, including the pilot. All recorded blocks have drafts on 73 leaves. No English blocks have editorial acceptance. The counts include headings, margins and page furniture. |
| Remaining work | 8,465 blocks in 575 pending requests. Review transcription questions, link proposals and English drafts separately. |

### Continue the combined AI work

```sh
python3 publisher/volume_ai.py prepare
```

Read `build-private/ai-queue/queue.json` for the pending requests. Preparation sends nothing. The [volume AI guide](volume-ai.md) explains the glossary, passage context, draft validation and decisions. Check `build-private/volume-review.json` for individual review targets. Retain validated responses and decision records under version control and rebuild. The [matching guide](volume-entities.md) explains the earlier automated pass. AI review for transcription corrections remains a later step.

## Inspect the browser edition

The same command builds `build-private/site/`. Use `python3 publisher/volume.py --site-only` to refresh only the site and review data. The standalone copy then retains its previous version. Rebuild both before comparing them.

For a local browser test, serve **only** the generated site on the loopback interface.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory build-private/site
```

Open [the interactive reader](http://127.0.0.1:8000/) or [the basic HTML for printed page 1](http://127.0.0.1:8000/read/0050.html). Stop the server with Control-C. The plain local server provides text and downloads. Hosted scan requests require the protected image service. Use the standalone reader for local facsimile comparison.

- `site/index.html` opens at the definition. The browser loads additional passages in groups of 32 export positions. **Index** fetches the authority list. Full text searches and linked passage counts load the remaining volume data before counting.
- `site/read/` supplies 1,346 individually linked HTML pages for basic reading without JavaScript. Filenames follow the export sequence.
- `site/data/<revision-prefix>/` holds Latin and English TEI, the coverage report, index and passage files. `site/manifest.json` records inputs and hashes. Keep `volume-data.json`, the review ledger, pending requests, local scans and credentials outside the served tree.

## Verify the build

After generating the volume, run these checks with Python and Node.js 22 or later.

```sh
python3 tests/test_outline.py
python3 tests/test_latin_volume.py
python3 tests/test_volume_entities.py
python3 tests/test_volume_ai.py
node tests/volume.cjs
```

Repeat the [pilot comparison](../../README.md#verify-a-checkout) separately. Test the [reader controls](reader.md#reader-checks-for-every-edition), multilingual text, a partially translated leaf, missing scans, the printed indexes, links to the pilot passages and a failed data request. Compare hashes from two builds with the same inputs. The [source inventory](volume-01.md) records outstanding PAGE XML checksum discrepancies and limits of the image audit.

Follow the [Cloudflare procedure](cloudflare.md) for separate media checks and protected staging. No build command here provisions storage, changes DNS or publishes content. Keep editorial approval, permission to use the scans, choice of host and the [release decision](releases.md) separate. Any print publication requires its own editorial and rights review.
