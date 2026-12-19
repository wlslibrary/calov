[Editorial handbook](README.md) / Volume III

# Volume III · Review 2

Abraham Calov, *Systema locorum theologicorum*, Tomus tertius, *De personis et operibus divinis, deque salutari Dei fruitione*. Wittenberg, Andreas Hartmann, printed by Michael Werde, 1659. [SUB Göttingen, 8 TH TH I, 476/39:3](https://gdz.sub.uni-goettingen.de/id/PPN787620203) · PPN787620203.

The [deposited Transkribus export](../../sources/Systema-Locorum-Theologicorum-Vol-3-Quo_3995343) is document 3995343 at [22bbdbc](https://github.com/wlslibrary/calov/commit/22bbdbc5c37bc35fce687d6679db68ceb6ab2670). METS records 19 December 2026 at 04:51 CET. Keep the original export ZIP independently. Preserve the Göttingen notice on the first image. Include this public deposit in the [image distribution review](volume-01.md#image-distribution-needs-a-decision). Restrict the assembled reader and review files to authorized reviewers.

## Evidence and exceptions

The [SHA-256 inventory](volume-03.sha256) covers all 2,591 source files. Paths are relative to the outer document directory. The [intake record](../../editions/calov-systema/v03/intake.json) gives per-leaf hashes, lengths and line counts. Run the [auditor](examples/check-volume-03.py) against the intact export before rebuilding.

| Check | Result |
| --- | --- |
| Facsimiles | 1,294 ordered JPEGs totalling 962,824,850 bytes. All decode, match their METS MD5 values and agree with the PAGE and TEI dimensions. |
| PAGE and TEI | All 49,565 lines agree in sequence, identifiers and whitespace-normalized text. Their boxes and the boxes of 7,856 regions agree. Preserve the PAGE polygons. |
| Original text | 1,269 positions have transcribed lines. The edition retains separate headers, catchwords, marginalia and printed numerals. Marginal note targets inferred from page geometry require review. |
| Supplement | 14 additional leaves, 237 blocks, 456 line segments. All 73 questions link to proposed headings in the text. Review all 307 locator links. |
| Alignment | 8,093 Latin blocks with corresponding English draft entries on 1,283 leaves. See the [build receipt](volume-03-review-2.json) for counts and fingerprints. |

**Unresolved file checksums.** All 1,294 PAGE XML files differ from the MD5 values recorded in METS. The line and geometry comparison establishes agreement with the deposited TEI at that level. It cannot establish why the bytes differ. Compare the originals with the export ZIP and Transkribus history. Preserve the deposited checksums.

## Reading map

Use leaf numbers for facsimiles. Use the passage identifier when citing a particular argument. The title page is on 6, the dedication begins on 8, and the preface begins on 38. Leaf 40 opens at printed page 1. Printed numerals can repeat or depart from the sequence.

| Article | Opening leaf | Chapter openings |
| --- | ---: | --- |
| I · The Holy Trinity | 40 | 46, 100 |
| II · God the Father | 192 | 192, 230 |
| III · The Son of God | 274 | 274, 391, 574 |
| IV · The Holy Spirit | 734 | 734, 797, 842 |
| V · Creation | 921 | 921, 966 |
| VI · Providence | 1166 | 1166, 1228 |
| VII · The enjoyment of God | 1255 | 1255 |

The closing prayer is on 1275. The [supplement](../../editions/calov-systema/v03/supplement) follows the printed index in column order on 1276–1289. The remaining eleven image-only positions are 1–5, 7 and 1290–1294. These include the provider notice, binding and endpapers, stamps, a manuscript mark and a target. An image-only designation makes no claim that a leaf is blank.

## Editorial review

The original TEI is unchanged. The edition records the proposed catchword *in* at 978 as a low-certainty supplied reading. Its export zone was empty. AI read the printed index directly from the images and supplied a separate English draft. The segment boxes are estimates. The reader and the TEI distinguish this work from the deposited transcription. Verify the 238 supplied records against the images using **verification.csv**. Review the five unresolved divisions in **word-divisions.csv**, including *ter-* on 746 with *tium* in the catchword and *nec* at the start of 747.

Four ambiguous Scripture readings on leaves 118, 301, 999 and 1158 are listed in **scripture-checks.csv**. The reader withholds their automatic single-verse links. The scans support the numerals but leave the intended verses in doubt.

Both languages preserve printed index references. A link can propose a different destination based on a matching heading or the sequence of the text. For example, the numeral 298 can lead to the question on 198. The two occurrences of 1115 require distinct destinations. Inspect the nine discrepancies in **locators.csv** and compare the relevant images. A proposed link does not authorize a change to the printed reading.

| Index leaf | Index numeral | Proposed location in sequence | Target passage |
| ---: | ---: | ---: | --- |
| 1276 | 32 | 22 | `cal-v3-x0061-08` |
| 1279 | 298 | 198 | `cal-v3-x0237-04` |
| 1279 | 277 | 227 | `cal-v3-x0266-05` |
| 1280 | 575 | 375 | `cal-v3-x0414-07` |
| 1281 | 575 | 525 | `cal-v3-x0564-04` |
| 1281 | 574 | 576 | `cal-v3-x0615-06` |
| 1283 | 758 | 778 | `cal-v3-x0817-04` |
| 1287 | 1115 | 1113 | `cal-v3-x1152-03` |
| 1288 | 1103 | 1203 | `cal-v3-x1242-04` |

The 601 [response files](../../editions/calov-systema/v03/volume-ai) pair English drafts with input fingerprints. They also record proposed people, works, places, councils and concepts. Uncertain identities remain distinct. The [heading map](../../editions/calov-systema/v03/headings.json) supplies context for the argument. [Reading terms](../../editions/calov-systema/v03/reading-terms.json) give selected examples in context. Treat every subject link, discourse label and Scripture reference as a proposal. Check who is speaking before attributing a claim to Calov.

Check the English against the Latin and the scans before quotation. Running heads and marginal notes have their own entries. The English pane identifies incomplete or unclear catchwords by quoting the source cue. A joined word is translated with the passage where it begins. Hide page furniture for continuous reading.

## Rebuild and check

From the repository root, use Python 3.11 or newer, Pillow for the inventory check and Node.js for the reader tests. The build uses the deposited files and the stored draft responses locally.

```sh
python3 docs/edition/examples/check-volume-03.py
python3 publisher/volume_three.py
python3 publisher/volume_three.py --queue
python3 publisher/review.py --volume 3
node tests/volume.cjs --volume-3
node tests/reader-panes.cjs
node tests/add-volume.cjs
```

Expect zero outstanding translation requests. Keep **build-private/v03** out of Git. The standalone reader includes the full text, both TEI files and 31 selected images, including all index leaves. Select the original image directory for other facsimiles. The standalone English reading copy contains the full draft. The hosted edition requests images only from the protected service. Follow the [three-volume hosting instructions](cloudflare.md) for a private update.
