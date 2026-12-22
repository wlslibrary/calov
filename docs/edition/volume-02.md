[Handbook](README.md) / Volume II

# Volume II · Source audit

Abraham Calov, *Systema locorum theologicorum*, Tomus secundus, *De cognitione, nominibus, natura & attributis Dei*. The title page on leaf 0006 reads Witebergae, Andreas Hartmann, printer Johann Röhner, 1655. The [Göttingen volume](https://resolver.sub.uni-goettingen.de/purl?PPN787619213) has shelfmark **8 TH TH I, 476/39:2**, PPN787619213, within work PPN787615226. Preserve the original notice on the first leaf. Credit Göttingen State and University Library (SUB Göttingen) using the shelfmark and permanent link above. See [source credit and reuse](volume-01.md#source-credit-and-reuse).

[Source commit e837f44](https://github.com/wlslibrary/calov/commit/e837f44ed4f7de2e1048d6399f4ae3a293be9a49) contains the [unpacked export](../../sources/Systema-Locorum-Theologicorum-Vol-1-De-N_3926004/Systema-Locorum-Theologicorum-Vol-2-De-C_3978183) for Transkribus document **3978183** inside Volume I’s outer directory. Treat each document as a separate witness. The METS creation timestamp is 19 December 2026 at 02:32 CET, 18 December at 7:32 p.m. in Wisconsin. Retain the original export ZIP independently.

## Checks on the deposited files

| Test | Result |
| --- | --- |
| File identities | All 1,455 lengths and Git blob IDs agreed with the source tree. The [SHA-256 inventory](volume-02.sha256) uses paths relative to the Volume II package. |
| METS and PAGE | 726 ordered JPEG/PAGE pairs, 726 TEI surfaces and 726 page breaks. Filenames change form at 0276. Follow METS order. |
| Images | All 726 decoded, with matching METS checksums and dimensions consistent with PAGE and TEI. JPEGs total 665,992,493 bytes. |
| Text | All 24,927 line identifiers, page assignments, order and whitespace-normalized Unicode readings agree between PAGE and TEI. 671 leaves contain transcribed lines. |
| Geometry | All 29,788 internal facsimile references resolve. Bounding boxes agree across 4,135 region zones and 24,927 line zones. Retain the more precise PAGE polygons. |

**Open exception.** All 726 PAGE XML file digests differ from the MD5 values supplied by METS. The Git copies match the deposit and the line comparison passed. Neither check identifies the reason for this byte discrepancy. Compare the files with the original ZIP and Transkribus export history before replacing anything. Preserve the METS file unchanged.

Run the [audit](examples/check-volume-02.py) from the repository root with Python 3.11+ and Pillow, with all images available. Pass the outer Volume II directory as an optional argument for an independent copy.

```sh
python3 docs/edition/examples/check-volume-02.py
```

The check accepts the recorded PAGE exceptions only with a matching SHA-256 inventory. It does not validate a TEI schema, establish transcription accuracy against the printing or prove a Transkribus restore. The 12 editorial comments include corrected readings and page labels. Retain them as evidence.

## Reading map and gaps in the Transkribus export

The following numbers are export positions. Visual inspection covered every position without lines and selected text-bearing images. The original export lacks the final 43 printed pages of text. Review 2 supplies them from the images. PAGE status changes from GT to NEW at 0678 and remains NEW through 0726. The six preliminary images without lines carry GT status.

| Positions | Contents |
| --- | --- |
| 0001–0005, 0007 | Provider notice, cover, bookplate, barcode leaf, flyleaf, and library stamp on the title verso. No lines. |
| 0006, 0008, 0022 | Title, dedication, *Ingressus* on printed page 1. |
| 0046–0669 | Chapters I–XII. The export also gives the first index a chapter-heading tag. |
| 0670–0673 | *Coronis doctrinae de attributis Dei*. |
| 0674–0683 | Index of chapters, subjects and questions. The available transcription stops after 0677. |
| 0684–0687 | Index II, Scripture passages explained. Facsimile only. |
| 0688–0705 | Index III, authors cited. Facsimile only. |
| 0706–0719 | Index IV, words and things. Facsimile only. |
| 0720 | Errata. Facsimile only. |
| 0721–0726 | Endpapers including a handwritten mark at 0724, back cover and color target. No lines. |

Keep this evidence about the original export distinct from the later editorial transcription. Reconcile a later export against this snapshot and preserve the link between each line and its source.

## Review 1 (historical)

The [build receipt](volume-02-review-1.json) records the exact inputs and outputs. The reader opens on the *Ingressus*, printed page 1 on leaf 22. Choose the volume in Contents to switch on the protected site. Use View to rearrange the Latin, English and facsimile panes. To inspect a source gap, open leaf 678 and then leaf 720. Use the facsimile pane for both. The offline copy embeds the source notice and ten samples. The Scans control accepts the inner directory of original JPEGs.

The Latin projection keeps region and line geometry, the 12 comments, printed labels and the order of the export. It joins divided words where the catchword and continuation permit. Inspect the 11 uncertain joins separately. The sequence jumps from printed 253 to 256. Every intervening export position is accounted for. Preserve that distinction when citing a page. The page map infers the Göttingen image numbers by allowing for the first, modern notice. Check the original before citing an inferred number.

The aligned English includes marginalia, running titles and catchwords. Fragments of words may survive as fragments in the English furniture. The continuous English reading copy hides furniture. The semantic index uses provisional names and terms, biblical citations, printed page references, evidence for the subjects of headings and cues for stages in the argument. A proposed authority is an aid to review. For example, the index keeps an unqualified Crocius separate from Johann and Ludwig Crocius. The question on middle knowledge is on leaf 535. What Calov reports or asks there must be distinguished from his conclusion.

OpenAI Codex prepared the English drafts and proposed links in ChatGPT. Coverage measures the presence of aligned readings. Human editorial review is pending.

## Review 2 · Indexes and errata

The [Review 2 receipt](volume-02-review-2.json) records 714 leaves with aligned text. The original 4,135 blocks and English drafts remain unchanged. The [43 supplementary records](../../editions/calov-systema/v02/supplement) contain the Latin transcribed from each image, an English draft, the source image SHA-256, approximate line boxes and provisional annotations. The reader marks this material for human review. The standalone reader built with the originals embeds every image from 678 through 720. Use **View → All three** to see both texts and the scan together.

| Leaves | Review work |
| --- | --- |
| 678–683 | Check the continuation of Index I, especially the questions and conclusions. |
| 684–687 | Check 147 Scripture entries, including inherited book names, repeated citations and historic numbering. |
| 688–705 | Check the 312 author headings against the print. A heading can refer to a group or an ambiguous surname. |
| 706–719 | Check 183 subject headwords, each headword’s scope and entries that continue from the previous column or leaf. |
| 720 | Compare the 108 erratum records with the print and the destination passages. Check Greek and Hebrew characters, line counts and instructions in particular. The body retains the earlier readings. |

The new material comprises 1,082 blocks, including page furniture. The 2,831 line segments can share a printed baseline, especially in the errata. They have estimated coordinates and separate attribution in the TEI. Latin line breaks, column numbers and entry identifiers connect the readings to the images. The English TEI aligns by passage. The Latin TEI uses taxonomy pointers and stand-off links. The JSON-LD graph records the text spans and the proposed semantic relationships.

The supplement proposes 2,467 index links and 108 erratum links. Check all destinations. The page labels on the destination leaves can differ from the sequence, and erratum line targets are estimates. Eight problematic locators remain unlinked, including the apparent “p5.76” under Fulgentius and “p.4447” on leaf 719. A proposed emendation of a reference is not evidence of its intended destination.

Begin with `tables/verification.csv`, or use `tables/errata.csv` to review just the printer’s corrections. Import the files as UTF-8 text. Record the reviewer, date, judgment and comments. Read the notes and compare the Latin, English, named entities, subjects, Scripture references and page links with the scan. Apply agreed changes to the versioned records. Recheck character offsets, line boxes and printed page references after changing a reading. Preserve the deposited text and scans.

### Rebuild and check

Run these from the repository root. Build into the separate, ignored Volume II directory. Use the original Latin witness alongside the glossary, 307 versioned response packets, heading evidence and 43 image-based records. Each packet is checked against its source fingerprint before the reading copy is written. Only complete, checked releases belong on the private site.

```sh
python3 publisher/volume_two.py
python3 publisher/volume_two.py --queue
python3 publisher/review.py --volume 2
node tests/volume.cjs --volume-2
node tests/reader-panes.cjs
node tests/add-volume.cjs
```

The expected queue is empty. The full review check requires 5,217 English entries and verifies each source fingerprint and TEI pointer. Use the CSV files in `build-private/v02/tables/` for comparison. Keep corrections in the versioned source responses or decision records. Generated files are replaced on the next build. To produce a text-only build with no embedded examples, omit the source JPEGs. The full audit and image importer require the originals or the appropriate pinned inventory.

### Earlier private installation (Review 2)

The host remains behind the existing Cloudflare Access policy and the Worker checks the host and reviewer identity. No DNS changes, new sharing links or public R2 endpoints are required. All 726 originals were copied into the private bucket and checked against METS during the initial intake. The original Git source commits remain the fallback for missing JPEGs. Replace this recovery path before removing the source history.

Build the first volume with `python3 publisher/volume.py --site-only` and retain its Review 2 text revision. Run `python3 hosting/add-volume.py --site build-private/v02/site --first-site build-private/site --previous "$PREVIOUS" --out "$PRIVATE_STAGE"` with the trusted current read-only module and an empty private staging directory, both outside Git. Save the prior read-only deployment for rollback. The linked first-volume shell uses the same Volume I reading data and pages. Recheck the revision before each update.

Follow the [protected staging procedure](cloudflare.md). Store the numbered packets through the authenticated staging page, verify every receipt and replace the temporary code with the generated read-only module. Verify both volumes and a distant image in each. Check that the temporary transfer forms do not resolve. Keep generated modules, site addresses, staging data and detailed access settings out of public version control. When necessary, return to the previous read-only version using its original stored objects.
