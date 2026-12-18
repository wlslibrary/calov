[Handbook](README.md) / [Volume I](volume-01.md) / Page map

# Finding and citing a page in Volume I

Use the passage ID and the local image sequence to disambiguate a citation. For example, the opening definition is on printed page 1, local image 0050, Göttingen scan 49. Printed page 4 occurs both in the dedication and in the first chapter. Some scans have no printed number.

The [map builder](../../publisher/outline.py) checks every page break against its source surface, retains the image dimensions and assigns stable local IDs. It selects 38 navigation stops, including all five chapters, the supplement, four printed indexes and errata. The short outline labels are editorial. A new section can start partway down the destination page. Index III starts below the end of Index II on image 1296.

## Evidence for each locator

| Field | Evidence and limits |
| --- | --- |
| `seq`, `id`, `surface` | The 1,346 export positions include a modern provider notice at 0001. It has no historical scan number. |
| `scan`, `scanStatus`, `href` | Ten pilot links have checked provider canvases. For the other 1,335 historical images, the proposed scan is one less than the local sequence. Those links are marked `inferred`. Check them against the manifest and witness before publication. Only checked records have a `canvas` ID. |
| `printedRaw`, `printed` | The transcription supplies 1,244 page numbers as TEI `fw` elements. The display drops a final period. The remaining 102 images have no transcribed number. Preserve literal inserts 896 - I through 896 - IV on 0946–0949. |
| `printStatus`, `expectedPrinted` | Seven anomalous transcriptions have a separate possible lookup value inferred from their neighbors. Confirm against the image before recording a printing or transcription error. Retain the transcribed locator in every case. |

| Local image | Transcribed number | Possible lookup |
| --- | --- | --- |
| 0385 | 36 | 336 |
| 0459 | 40 | 410 |
| 0461 | 42 | 412 |
| 0470 | 46 | 421 |
| 0527 | 474 | 478 |
| 0528 | 475 | 479 |
| 1026 | 975 | 973 |

Fifteen images lack line zones. The notice on 0001 and the unnumbered verso on 0929 have descriptions. Leave 0002–0006, 0009, 0011 and 1341–1346 unclassified until visually checked. Missing line zones alone cannot establish that a page is blank.

Run `python3 tests/test_outline.py` against the deposited export. For a new witness, establish its own outline, numbering exceptions and checked canvas landmarks. Keep inferred labels separate from primary evidence and verify re-used passage links after every rebuild.
