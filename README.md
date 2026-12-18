# Abraham Calov · Systema locorum theologicorum

**Wisconsin Lutheran Seminary Library · Volume I · Private editorial review · Reader 0.4.0 · Review 2**

Read the 1655 volume from the preliminaries through the indexes and errata. The transcription covers 52,899 lines at 1,331 of the 1,346 export positions. All 8,896 transcribed blocks have an aligned English draft. The translation, identification of people and concepts, and analysis of the argument await editorial review. Review 2 is the current private review edition. The repository is public and includes the versioned draft text. The hosted reader and its R2 objects require authorization. Volumes II–XII are outside this build.

[Volume I guide](docs/edition/volume-build.md) · [Editorial handbook](docs/edition/README.md) · [Source inventory](docs/edition/volume-01.md) · [Private hosting](docs/edition/cloudflare.md)

## Open Volume I locally

In GitHub Desktop, open the repository in Terminal. From the repository root, with the original export present and Python 3.11 or later, run the following commands on macOS.

```sh
python3 publisher/volume.py
python3 publisher/review.py
open build-private/Calov-Volume-I-Review-2.html
```

For continuous English, open `build-private/Calov-Volume-I-English.html`. For parallel reading on other systems, open the Review 2 HTML in a current browser. The volume number is **Roman I**. The reader opens at Calov’s definition of theology. Choose **View → All three** to add the facsimile. The standalone file can include the ten pilot images and Göttingen’s source notice. Use **Scans** in the facsimile pane to connect the inner folder of JPEGs on this device. The folder stays local.

- Select the page number to find a printed page, a scan or a leaf. Try *scan 49* or *leaf 50* for printed page 1. Choose **With English drafts** to locate available translations.
- Use **Search** for Latin or English. In **Index**, try *salutem* or *Matt 16:17*. Check the context of proposed links. Browser Find covers the displayed page.
- Try **Search → Argument role → Objection** with the query empty, or **Index → Implicit faith** to see related concepts. Open **About → Browse translator’s notes** to check difficult passages. About also provides both TEI files and the reading data. **Cite** records the selected passage.

The build runs locally. It makes no uploads and triggers no deployment. Keep review copies private while WLS checks Göttingen’s terms. GitHub holds versioned sources, code and editorial decisions. The first private deployment serves the generated site and original scans through a Cloudflare Worker with Access and private R2. The [hosting guide](docs/edition/cloudflare.md) also covers Workers Static Assets and smaller image derivatives. The original image deposit remains in place pending a separate decision. Keep new scans outside Git.

## How the edition is made

People transcribed the text with assistance from Transkribus. The [publisher](publisher/) converts the export, preserves passage links and checks the editorial evidence. [Automated matching](docs/edition/volume-entities.md) proposes names, terms and references. [AI processing](docs/edition/volume-ai.md) adds further links and aligned English drafts in the same reading. Editors review these independently. A later AI check for transcription errors has its own decision process.

See the [volume build and checks](docs/edition/volume-build.md) for generated files, counts, known gaps and the review workflow. The [semantic guide](docs/edition/semantics.md) explains the evidence and the research export.

## Ten-page pilot

The [earlier pilot](docs/edition/pilot.md) remains a separate comparison and regression test. Its filename ends in **Arabic 1**. Its Latin and English TEI in [v01](editions/calov-systema/v01/) cover the sample. Keep them available when building the volume.

```sh
python3 publisher/build.py --offline
open build-private/Calov-Volume-1.html
```

Run `python3 publisher/build.py` for the pilot text reader in `dist/index.html`. The pilot’s `--reviewed-only` option limits English and annotations to accepted records. The volume review build has its own workflow.

## Verify a checkout

For full-volume checks, follow the [volume guide](docs/edition/volume-build.md#verify-the-build). To repeat the pilot comparison, use the original package and Node.js as well as Python.

```sh
python3 tests/check_tei.py
python3 tests/check_enrichment.py
python3 tests/check_english.py
python3 tests/check_build.py
node tests/search.cjs --benchmark
node tests/render.cjs
```

Open the generated `build-private/reader-check.html` to run the browser checks. Repeat the [shared reader checks](docs/edition/reader.md#reader-checks-for-every-edition) on the actual reading copy. The [pilot report](docs/edition/pilot.md) records the historical PAGE XML checksum differences and independent checks.
