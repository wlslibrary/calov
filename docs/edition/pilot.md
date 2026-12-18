[Handbook](README.md) / [Volume 1](volume-01.md) / Pilot report

# Review ten selected pages of volume I

**18 December 2026 · Reader 0.2.1 · Latin and English 0.1.0 · `calov-v01-pilot-1`**

[Build locally](../../README.md) and open the private review copy. The reader begins at the definition of theology. The [English translation](translation.md) is a working draft. The ten pages are deliberately discontinuous. Arrows move between selected pages. The volume button explains coverage. Publication is on hold while WLS checks Göttingen’s conditions and seeks any necessary permission.

## A first reading

| Try this | What to check |
| --- | --- |
| Use browser Find for *cognitionis* on page 1 | The entire word is selected in continuous reading. Click *cogni* and *tionis* to locate their respective lines on the scan. Switch **Lines** on to see the original division, then off again. |
| Select *salutem aeternam* in each of the first two paragraphs | Each occurrence opens **Eternal salvation** once. **All linked passages** shows two passages. Check that the dropdown arrow has a visible gap on both sides. |
| In **Index**, type *salut*, then *salutem* | The list narrows from two concepts to one. Open the record and return with **← Index** to recover the search. Try *Matt 16:17* and filter by **Scripture**. Use **Reset** to start over. |
| Choose **View → All three** | Compare the transcription, English and scan. Select a translated paragraph and check the corresponding Latin. On a phone, **English** switches languages. |
| Show the opening lines on page 1, then hide them | Check that the control changes from **Show** to **Hide** and **Aa** reflects the same state in both readings. |
| Select the dagger after “eternal salvation” | Compare the [translation policy](translation.md) and note on *habitus practicus*. Use the number beside it for the original marginal note. |
| Search English for *predestination* | Four matches include one in the margin. Open a result, check its source and select **Cite → English**. |
| Search for *θεόλογος* and *exponitur* | The Greek catchword does not create a second hit. The Latin word occurs once at the end of page 149. Follow the continuation to *nitur* on 150. |
| Open **Index → Predestination** | Compare four explicit mentions, a passing reference on page 226 and a main treatment on 227. The marginal question is distinct from the paragraph. All are AI proposals. |
| Open the printed **Indexes II & III** | Compare the printed locators for *Aben Ezra* and *Abrabanaël* with the proposed destinations on pages 149 and 2. Keep the two spellings of each name visible. |
| Open **Errata** and select the entry for page 150 | Compare the proposed correction with *Esai. LXVII.3.* in the transcription. The printed instruction and the unaltered reading remain available. |
| Select a passage, then **Cite** | Copy the citation or export CSL-JSON. Check volume, printed page, passage ID, pilot version, shelfmark and source link. A local fragment is usable within this file. No permanent public address has been issued. |
| Choose **About** or export a search | Download the pilot TEI and reading data. Inspect the original notice in the image copy. A result export records the query, snapshot, run, evidence and coverage. |

Use **Aa** to change type size, line spacing, italics, marginalia, opening lines, page furniture and linked terms. Use **/** to search and **Escape** to close a dialog. Results can be limited to body, margins, title, indexes or errata. Whole words and variant folding are independent options. Search is within reading blocks. An arbitrary phrase spanning separate blocks is outside the current search scope.

## Reader change on 18 December 2026

Reader 0.2.1 corrects word divisions, duplicate controls within a single occurrence and formatting that could leak past a Greek or italic span. It adds a searchable index and consistent spacing for dropdown arrows. The Latin and English TEI, passage IDs, annotation decisions and snapshot remain unchanged. Rebuild the HTML with the updated reader. No editorial migration is needed. See the [repeatable checks](reader.md#reader-checks-for-every-edition).

## What was built and verified

The [work map](../../editions/calov-systema/work.json) distinguishes the export sequence, printed label and provider canvas. Local pages 0010, 0050–0051, 0198–0199, 0275–0276, 0929, 1296 and 1340 correspond to scans 9, 49–50, 197–198, 274–275, 928, 1295 and 1339. The unnumbered verso at 0929 shows ink through the leaf. Local 0001 is the provider notice and sits outside the ten-page selection.

- **Source.** The original TEI and METS agree structurally on 1,346 page positions and their files. The TEI contains 52,899 linked line beginnings. The [intake report](../../editions/calov-systema/v01/intake.json) gives file-level checks for the ten selected pages. The ten JPEGs match their METS checksums. **All ten PAGE XML files differ from their historical METS MD5 checksums.** The exported PAGE and TEI agree in line IDs, order and text across all 367 sample lines after selecting the printed abbreviation and normalizing whitespace. Removing export metadata and a filename prefix from an in-memory copy reproduces the stored checksum for 0929 only. Preserve the files and compare with the original archive if available. The other nine differences remain unexplained.
- **Master.** The [pilot TEI](../../editions/calov-systema/v01/source.xml) preserves 61 regions and 367 lines. The test compares source text, break markers, polygons, identifiers, order and references. The working master also passed RELAX NG validation with TEI P5 All 4.11.0 using lxml 6.1.1 and a [schema copy](https://github.com/DigitalHumanitiesCraft/mhdbdb-tei-only/blob/main/schema/tei_all.rng) with SHA-256 `ecc49f00c37f490b5df716b672e3dba635eb1e49ccd88fb969859498df42c084`. Local Schematron rules, a project ODD and full editorial collation remain open.
- **AI work.** [Batch calov-v01-ner-001](enrichment.md) proposes 33 index records, 62 occurrences, 17 topical assignments and three printed cross-references. No human acceptances are recorded. The review build labels these proposals. The reviewed-only build removes them. These figures describe a selected trial. Completeness and model accuracy remain unmeasured.
- **English.** All 61 blocks, including 11 marginal notes and 19 blocks of page furniture, have stable source links. One blank leaf is explicitly mapped. The [English TEI](../../editions/calov-systema/v01/translation.en.xml) includes 25 separate translator’s notes. It passed the same TEI P5 All schema check as the Latin. Human editorial approval remains pending.
- **Reader.** Tested desktop and narrow layouts, marginalia, navigation, source highlighting, printed links, search and the distinction between mentions and treatment. The bilingual test used the actual English draft with the original scans. Narrow-screen checks included a 320-pixel phone layout. Keyboard, screen-reader and device testing with readers should continue.
- **Build.** Python 3.12.16 and Node 24.24.0 were used for checks. Repeated builds produced identical SHA-256 digests. Bilingual text HTML is 471,532 bytes. Private HTML is 14,398,508 bytes including eleven unmodified JPEGs. The earlier Latin-only local preview loaded in about 600 ms. Internet delivery time remains unmeasured.
- **Search.** All eleven [cross-volume cases](examples/search-cases.json) passed on synthetic material. Across 12,000 synthetic passages in twelve volume groups, median in-memory query times over five warm runs were 67 ms for a form, 73 ms for a lemma and 39 ms for a folded form. These exclude network, indexing and result rendering. No second volume is available for a real comparison.

## Before expanding the conversion

1. Record editorial decisions on the definition and marginalia, *Aben Ezr*, the two author-index destinations, the page 150 erratum, the treatment of *praedestinatio* and the distinction between archetypal and ectypal theology. Retain unresolved questions. Use the [AI review ledger](enrichment.md) for annotations and the [correction form](forms.md) for textual work.
2. Add the difficult early leaves 0007 and 0008 and examples from all four printed indexes. Verify supplied passages against their witnesses. Classify the remaining surfaces without line zones. Expand the checksum investigation and verify the provider map across the volume.
3. Replace the pilot’s single configured cross-page join and page-specific display choices with tested general conversion rules. Keep passage and source identifiers stable. Extend the authority register, split large resources for on-demand loading and measure performance again. The private single-file reader is for the sample.
4. Rehearse a full build and restoration before release. Complete credits, access and reuse decisions, including the already deposited source images. Follow the [release checklist](releases.md). No hosting, DNS, repository access or publication setting was changed by this pilot.
