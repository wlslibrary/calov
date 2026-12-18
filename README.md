# Abraham Calov · Systema locorum theologicorum

**Wisconsin Lutheran Seminary Library · Volume I · Working pilot 0.1.0**

Read ten selected pages from the 1655 *Systema* beside the Göttingen scans. Start with Calov’s definition of theology on printed page 1. Select a word to find its line on the scan, follow the printed marginal note or search for *exponitur*, which crosses pages 149–150.

[Review the pilot](docs/edition/pilot.md) · [Editorial handbook](docs/edition/README.md) · [AI enrichment and review](docs/edition/enrichment.md) · [Source inventory](docs/edition/volume-01.md)

## Open the reader locally

From the repository folder in GitHub Desktop, open Terminal. Use Python 3.11 or later with the standard library. On macOS, run the following commands with the original export present.

```sh
python3 publisher/build.py --offline
open build-private/Calov-Volume-1.html
```

The single HTML file contains the ten page images and Göttingen’s source notice for local editorial review. Keep it private while WLS confirms the conditions of use. No web server or external calls are required. Opening an external source link goes to that site.

For the text reader with source links, run `python3 publisher/build.py` and open `dist/index.html`. This also generates `passages.json`, `source.xml` and `manifest.json`. Both builds show proposals for internal evaluation. Use `--reviewed-only` to restrict the separate annotation layer to accepted records. Neither command publishes a site.

## How the edition is made

People transcribe with assistance from Transkribus. AI processes the exported files, helps encode the text and proposes names, theological terms, subjects, Scripture references and links. Editors decide what to accept. A later check for errors in the transcription has its own review process.

| Directory | Purpose |
| --- | --- |
| [sources](sources/) | Original export, read without modification |
| [editions/calov-systema](editions/calov-systema/) | Work configuration, provisional TEI master, source comparison, AI proposals and editorial decisions |
| [publisher](publisher/) | Source checks, preparation and validation of AI annotations, static build |
| [reader](reader/) | Reading panes, search, index, citation and downloads |
| [tests](tests/) | Checks against the export and synthetic cross-volume examples |

## Verify a checkout

The comparison tests require the original package. Node.js runs the search tests without additional packages. The build test regenerates both local outputs.

```sh
python3 tests/check_tei.py
python3 tests/check_enrichment.py
python3 tests/check_build.py
node tests/search.cjs --benchmark
```

The ten PAGE XML checksums differ from the historical METS entries. The [pilot report](docs/edition/pilot.md) explains the independent checks and the remaining investigation. Stop if a file differs from the recorded SHA-256 snapshot.

The pilot is a technical and editorial trial. Volumes II–XII, a translation, full linguistic analysis and a public ontology remain future work.
