# Abraham Calov · Systema locorum theologicorum

**Wisconsin Lutheran Seminary Library · Reading edition · Reader 0.7.0**

The reader presents Abraham Calov’s Latin text alongside an aligned English draft and page images. Choose the volume in Contents to switch between the three hosted editions. Use **View → Pane order** or the arrows in a pane heading to rearrange the workspace. Search covers the open volume. In **Index**, use entries marked **Across volumes** to compare linked passages in other volumes. All three volumes await editorial review.

| Edition | Scans | Leaves with transcription | Lines or segments | Draft blocks |
| --- | ---: | ---: | ---: | ---: |
| [Volume I · Review 3](docs/edition/volume-build.md) | 1,346 | 1,331 | 52,899 | 8,896 |
| [Volume II · Review 3](docs/edition/volume-02.md) | 726 | 714 | 27,758 | 5,217 |
| [Volume III · Review 3](docs/edition/volume-03.md) | 1,294 | 1,283 | 50,021 | 8,093 |

Volume III covers the Trinity, the Father, the Son, the Holy Spirit, creation, providence and the enjoyment of God. **Verify the supplied catchword on 978 and the printed index on 1276–1289.** The index links all 73 questions to proposed headings.

Volume II includes all twelve chapters and the *Coronis*. Review 2 completes the four indexes and adds the printed errata. **Human verification is needed on leaves 678–720.** The image-based supplement adds 2,831 line segments to the original 24,927 lines. Check the readings, English and proposed links against the scans before citing or applying corrections.

## Facsimiles

Provided by: Göttingen State and University Library (SUB Göttingen), the holding library. Göttingen confirmed that Calov’s work is in the public domain and that these scans may be reused. The [Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/) describes the scans. WLS prepared the transcription, translation and annotations separately.

| Reading edition | SUB Göttingen shelfmark | Permanent source record |
| --- | --- | --- |
| [Volume I](https://wls-calov.library-3f3.workers.dev/) | `8 TH TH I, 476/39:1` | [PPN787615269](https://resolver.sub.uni-goettingen.de/purl?PPN787615269) |
| [Volume II](https://wls-calov.library-3f3.workers.dev/v02/) | `8 TH TH I, 476/39:2` | [PPN787619213](https://resolver.sub.uni-goettingen.de/purl?PPN787619213) |
| [Volume III](https://wls-calov.library-3f3.workers.dev/v03/) | `8 TH TH I, 476/39:3` | [PPN787620203](https://resolver.sub.uni-goettingen.de/purl?PPN787620203) |

[Göttingen’s complete set](https://resolver.sub.uni-goettingen.de/purl?PPN787615226) includes all twelve volumes. Volumes V and VI share [8 TH TH I, 476/39:5-6](https://resolver.sub.uni-goettingen.de/purl?PPN787622354). When reusing a scan, credit SUB Göttingen with the corresponding shelfmark or permanent link.

[Editorial handbook](docs/edition/README.md) · [Volume I inventory](docs/edition/volume-01.md) · [Volume II inventory](docs/edition/volume-02.md) · [Volume III inventory](docs/edition/volume-03.md) · [Hosting](docs/edition/cloudflare.md)

## Reading and editing

The end-user reader has no task list. Its scholarly apparatus retains the substance of textual uncertainties and translator notes. The separately authorized **editorial dashboard** supports the private case register, comparison with the scans, bilingual text corrections and controlled publication. [Review, correct and publish](docs/edition/editor.md) is the standard workflow for every volume. The [correction source](editions/calov-systema/corrections.json) contains approved readings only. Each editor saves an individual draft and submits it for review. Authorized publishers can release their own corrections. The publishing app updates the source and the reading edition. Its commit reference connects to private history with the editor, approver, time and affected passages. See [individual editor accounts](docs/edition/editor.md#set-up-an-individual-account).

## Build and review the series

The [Review 3 handbook](docs/edition/review-3.md) defines the workflow for **every subsequent volume**. Its [release record](docs/edition/review-3.json) gives source checks, text fingerprints and coverage. The [decision records](editions/calov-systema/review-3/) and [series builder](publisher/review3.py) preserve the evidence and repeat the checks across all volumes. Editorial approval remains a separate step.

With Python 3.11 or later and the verified deposits, run these commands from the repository root. Use an empty destination for each build. Keep the review material and internal files private.

```sh
python3 publisher/review3.py
python3 publisher/reader_release.py
python3 publisher/reader_offline.py
open build-private/reading-offline
```

Use `build-private/reading-offline` for the three standalone reading editions. Files inside `build-private/review-3` remain editorial evidence and include task language. Use **Scans** for local originals. For a text-only rebuild or the entire test sequence, see the [handbook](docs/edition/review-3.md). The [hosting procedure](docs/edition/cloudflare.md) publishes the three volumes together.

## Earlier builds for comparison

The following commands reproduce the per-volume data used as inputs to Review 3. They do not build the series edition.

### Open Volume III locally

[Rebuild and check Volume III](docs/edition/volume-03.md#rebuild-and-check) from its own Transkribus directory. The offline reader includes the full text and 31 sample images. The hosted version uses all 1,294 images.

### Open Volume II locally

Use Python 3.11 or later in the repository root. The second export is nested inside the outer directory of the first one as deposited. Leave the two source paths intact.

```sh
python3 publisher/volume_two.py
python3 publisher/review.py --volume 2
open build-private/v02/Calov-Volume-II-Reader-0.5.0-Review-2.html
```

The opening is printed page 1, leaf 22. Try **leaf 535** for the question on middle knowledge or **leaf 720** for the errata. With the full source present, the offline reader embeds all 43 supplementary scans and ten other images. Choose **Scans** and select the inner Volume II JPEG folder for the rest. Read the continuous English at `build-private/v02/Calov-Volume-II-English-Review-2.html`.

### Open Volume I locally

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

The build runs locally. GitHub holds versioned sources, code and approved readings. The [production Worker](docs/edition/cloudflare.md) serves a limited set of reading files and scans from private R2 storage. Editorial drafts, decisions, history, connection records and staging files remain restricted. Preserve independent backups of the source images. Restore missing scans to the matching release before publication.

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

For series checks, follow the [release checklist](docs/edition/editor.md#build-the-next-volume). To repeat the pilot comparison, use the original package and Node.js as well as Python.

```sh
python3 tests/check_tei.py
python3 tests/check_enrichment.py
python3 tests/check_english.py
python3 tests/check_build.py
node tests/search.cjs --benchmark
node tests/render.cjs
```

Open the generated `build-private/reader-check.html` to run the browser checks. Repeat the [shared reader checks](docs/edition/reader.md#reader-checks-for-every-edition) on the actual reading copy. The [pilot report](docs/edition/pilot.md) records the historical PAGE XML checksum differences and independent checks.
