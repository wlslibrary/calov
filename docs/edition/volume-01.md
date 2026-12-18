[Handbook](README.md) / Volume 1

# Volume 1 · Evidence and first build

**Start with printed page 1.** Open local image 0050 beside [Göttingen scan 49](https://gdz.sub.uni-goettingen.de/de/id/PPN787615269?tify=%7B%22pages%22%3A%5B49%5D%2C%22view%22%3A%22info%22%7D). The export calls the definition of theology a topic heading. A reader needs to find it as a proposition, read the marginal label *Theologiae definitio*, and follow the ensuing argument. The Latin crosses a line within *cognitionis*. The next paragraph cites Scripture. This single page tests most of the editorial design.

## Source of record

- [Source commit 505f958](https://github.com/wlslibrary/calov/commit/505f958f1543d95d68619cf20ab721f8f2fbfb7f) · [package](../../sources/Systema-Locorum-Theologicorum-Vol-1-De-N_3926004) · Transkribus document `3926004`. The METS creation date is 17 December 2026. Inspection date is 18 December 2026.
- Abraham Calov, *Systema locorum theologicorum*, *Tomus primus generalis*, Witebergae, 1655. Local image 0010 gives the imprint of Andreas Hartmann and printer Johann Röhner. The exported header ends with “Articulis fides”. The title page reads “Articulis fidei in genere”. Describe the printed title in the master and retain the export label as provenance.
- [SUB Göttingen, volume 1](https://gdz.sub.uni-goettingen.de/id/PPN787615269) · shelfmark `8 TH TH I, 476/39:1` · [work record PPN787615226](https://gdz.sub.uni-goettingen.de/id/PPN787615226). The provider groups 5/6 in one record. Give each logical volume its own identity and allow a provider object to cover several volumes.
- A suggested credit is “Digital images provided by the Niedersächsische Staats- und Universitätsbibliothek Göttingen, Göttinger Digitalisierungszentrum (GDZ), 8 TH TH I, 476/39:1, PPN787615269.” Link the specific record, include the applicable notice and distinguish the WLS editorial work.

### Image distribution needs a decision

The first local JPEG, `0001_p001.jpg`, is a modern SUB information sheet. It calls for written permission for electronic publication, places conditions on repository copies and calls for the notice to accompany copies. The GDZ viewer displays the [Public Domain Mark](https://creativecommons.org/publicdomain/mark/1.0/). SUB's [current reproduction guidance](https://www.sub.uni-goettingen.de/en/collections/benutzen/fotografieren-und-digitalisieren) requests contact about website use. Record both pieces of evidence. The mark alone does not tell us what arrangements apply to these downloads or delivery services.

**WLS will check Göttingen’s exact requirements and obtain permission if needed before publicizing the edition.** Include the existing public GitHub deposit in that review now. Check any permission already on file. If unclear, seek clarification from GDZ about repository storage, downloads, embedding, caching, credit and retention of the sheet. Record the answer and scope privately, publish the resulting terms. Until settled, use the images for local comparison and link to the GDZ viewer in any public prototype. Keep the facsimile pane in the design. Treat a change of repository visibility, history or file holdings as a separate decision by WLS.

## What is actually in the package

The outer folder holds a single TEI export beside the inner directory `Systema-Locorum-Theologicorum-Vol-1-De-N`. The inner directory holds `metadata.xml`, `mets.xml`, JPEGs and `page/*.xml`. There is no second TEI variant or original ZIP in this commit. The output resembles Page2tei. Confirm the setting from the export record. Do not infer it from the extension.

| Evidence checked | Result | Consequence |
| --- | --- | --- |
| Git inventory and full METS | 1,346 JPEGs and 1,346 PAGE XML files with matching stems. All 1,346 ordered METS pairs resolve by path and file ID. | Use METS order. Names change from `0275_p275` to `0276_Systema Vol 1_Page_0276`. |
| Full TEI parsed as XML | 1,346 surfaces, 1,346 page beginnings, 52,899 line beginnings and 52,899 line zones. All 63,141 `@facs` pointers resolve internally. | Retain the excellent line-level evidence. These checks do not establish schema validity or transcription accuracy. |
| Local graphics | All first graphic names match the JPEG inventory after URI decoding against the **inner** directory. The TEI itself sits one level above. | Resolve against a declared base, encode spaces once, and omit Transkribus service URLs from reader data. |
| TEI page sequence | Every `pb/@n` runs in export order, 1–1,346. Fifteen surfaces lack line zones. | Record printed labels independently. Classify blank, untranscribed and non-text leaves individually. |
| Structure | Only two `div` elements, but 11 `ab` chapter headings, 13 section headings, 235 topic headings over three levels, 1,179 paragraph continuations and 1,349 notes. | Reconstruct and verify an outline from typed blocks and contents. Many “headings” make complete assertions. |
| Editorial material | 151 `comment` elements, four abbreviation choices, custom language and index elements. Some comments indicate supplied text from other copies. | Review evidence for supplements, distinguish witnesses, preserve raw tags and convert to the [TEI profile](encoding.md). |
| Media size | JPEGs total 1,067,702,128 bytes before any reader code or index. | Deliver the reader separately from image storage. |

The TEI SHA-256 is `823f0a3852fedcbc2497850e50b4a7fb53b87eb4eda58fb238b8257bfb373368`. METS SHA-256 is `7d6a0abd9f2ed757cc5d97236ee2c4cb6647f519e5c37b3073e5d18e65da5e44`. These are file digests, distinct from Git object IDs.

### Sample checks and their limits

Compared the 428 PAGE lines on local 0010, 0050, 0275, 0276, 0497, 0929, 1270, 1293, 1296, 1327 and 1340 with the corresponding TEI line targets. IDs and order agree in this sample. After collapsing whitespace, one naive extraction differed on 0010 because concatenating both branches gives *Professor publicusP.P.*. Choosing the abbreviation recovers *P.P.*. Recognition metadata includes PyLaia model 39995 on 0050 and model 276049 on 1296. Record model histories by range when known. A page status alone cannot certify individual readings or identify contributors.

**Checksum exception.** The Git blob identities of all eleven sampled PAGE files were verified, yet their byte-level MD5 digests differ from the corresponding METS values. Seven JPEG spot checks (0001, 0002, 0010, 0050, 0929, 1345, 1346) matched METS. The PAGE discrepancy remains unexplained. Compare the original ZIP bytes and exported XML, including serialization and metadata, before deciding whether any text changed. Generate an independent SHA-256 inventory, retain METS unchanged and record exceptions. No complete binary comparison, restore or full transcription review is implied.

## Map the witness

The extra local sheet explains the apparent difference between 1,346 files and 1,345 provider scans. The sampled correspondences below are landmarks. Verify each canvas before shipping the map. Never compute a printed page by subtraction.

| Local sequence | GDZ scan | Anchor |
| --- | --- | --- |
| 0001 | — | Provider information and terms, outside the historic text |
| 0010 | 9 | Printed title |
| 0050 | 49 | Printed 1, *De Natura Theologiae* |
| 0497 | 496 | Printed 448, *De Scriptura Sacra* |
| 1269 | 1268 | Printed 1216 |
| 1270 | 1269 | Index I, chapters, matters and questions |
| 1293 | 1292 | Index II, Scripture passages explained |
| 1296 | [1295](https://gdz.sub.uni-goettingen.de/de/id/PPN787615269?tify=%7B%22pages%22%3A%5B1295%5D%2C%22view%22%3A%22toc%22%7D) | End of II and beginning of III, authors cited |
| 1327 | 1326 | Index IV, things and words |
| 1340 | 1339 | Errata |

Further local anchors are 0140 (chapter II), 0317 (III), 0816 (V) and 0950 (a separately headed treatment of the controversy). Classify preliminaries and appended works from the evidence. Preserve their relationship to the volume. Check all four printed indexes as independent leads for discovery. An entry may point to several places, miss others or use a different name. Record where it points, where the topic actually occurs and who made the link.

## First implementation ticket

See the [pilot results](pilot.md) and [AI processing and links](enrichment.md) for current work, test evidence and the remaining editorial decisions.

1. Run the [intake checks](intake.md). Keep the immutable package separate. Resolve the PAGE checksum question or document exactly what remains unknown. Obtain the manifest from GDZ's Export panel and test the correspondence of landmarks with the local images.
2. Build the first ten-page sample from 0010, 0050–0051, 0198–0199, 0275–0276, 0929, 1296 and 1340. Extend it with 0007 for Hebrew, 0008 for supplied text and examples from each index as needed. Check whether 0929 is a blank before assigning a status.
3. Check two contrasting joins. On 0198–0199 the body ends in *expo¬*, the catchword is *nitur* and the next paragraph fragment starts with *nitur*. Search and copy must yield *exponitur* once. On 0050–0051, *θεόλο¬* is a catchword preceding *θεόλογος*. Suppress the repeated stem in the reading view.
4. Demonstrate heading versus proposition, the marginal definition, a cross-page join, a Scripture range, an index link and an uncertain personal name. Use the [worked example](examples/passage.xml) and [discovery trial](discovery.md). Review with an editor before applying the conversion to the entire volume.
5. Deliver a local preview with one source-linked passage, selectable panes, an accessible outline, search, citation, About and a downloadable sample. Use dummy data only in tests. Record transfer size, first-load time and cross-volume query cost.
6. Apply the validated mapping to the rest of the book, reconcile omissions and run a release rehearsal. Generate the [English draft](translation.md) alongside entity recognition and linking. Maintain separate review records. Reserve AI transcription correction and full linguistic analysis for their own checks.
