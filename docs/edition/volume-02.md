[Handbook](README.md) / Volume II

# Volume II · Source audit

Abraham Calov, *Systema locorum theologicorum*, Tomus secundus, *De cognitione, nominibus, natura & attributis Dei*. The title page on leaf 0006 reads Witebergae, Andreas Hartmann, printer Johann Röhner, 1655. The [Göttingen volume](https://gdz.sub.uni-goettingen.de/id/PPN787619213) has shelfmark **8 TH TH I, 476/39:2**, PPN787619213, within work PPN787615226. Preserve the provider notice on 0001 and include this public GitHub deposit in the [image distribution review](volume-01.md#image-distribution-needs-a-decision).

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

## Reading map and gaps

The following numbers are export positions. Visual inspection covered every position without lines and selected text-bearing images. **43 printed pages at the back have images but no transcription.** PAGE status changes from GT to NEW at 0678 and remains NEW through 0726. The six preliminary images without lines carry GT status.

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

Transcribe and check 0678–0720 before claiming coverage of the full indexes or errata. Reconcile a later export against this snapshot and preserve the link between each line and its source.
