[Handbook](README.md) / Intake

# From Transkribus to the master

This procedure carries forward the WLS Calov and Quenstedt export checklist of 17 December 2026. Use the same steps for each volume and repeat the pilot for each new author. Use the [volume 1 evidence](volume-01.md) for actual filenames and exceptions.

People establish the initial transcription with Transkribus assistance. Once it is exported, use AI to inspect file structures, propose encoding and identify names, references and topics. Use deterministic checks to compare the result to the original. Keep model proposals separate through the [enrichment workflow](enrichment.md).

## 1. Capture a dated snapshot

1. Record collection and document identifiers, operator, export timestamp and selected versions. Check what “Latest” means for each page, especially those with later machine output. Retain page status, original order, blanks, covers, inserts, preliminaries, indexes, errata and unreviewed leaves.
2. Inspect column and region order. Distinguish section headings from running heads. Mark paragraphs, continuations, marginalia, page numbers, catchwords and signatures separately. Retain abbreviations, original tags, script distinctions, coordinates and custom vocabulary definitions.
3. Select page number plus filename where offered. Download **PAGE XML, matching full-size images, METS with structural elements, document metadata and Page2tei TEI**. Preserve original scans separately. Use all tags. Request line breaks and one zone per line where available. Leave automatic word splitting, estimated word boxes and predefined-only tag filters off. For the first sample, compare a separately named Standard TEI export if available. Record the actual options and software version.
4. Keep the original ZIP unchanged as the preservation copy after verifying it can be read. Work on a second, extracted copy with its internal paths intact. If only an unpacked directory survives, log that fact, checksum that directory file by file and archive it as a new snapshot. Never pass it off as the original ZIP.
5. Inventory all files with relative path, bytes, SHA-256, role and acquisition date. Record missing or duplicate entries, rights, differences from the preceding export and a private storage locator. Maintain independently recoverable copies, including one outside the working environment. Verify fixity again after transfer and on a scheduled basis. Keep contact details, account IDs, service URLs and private permissions out of publication files.

The original export is evidence. The edited master is a separate file. Once that master exists, reconcile each new export against the prior export **and** the edited text. Preserve stable IDs and reviewed readings. A replacement export never takes precedence merely because it is newer.

## 2. Check the package

From the repository root with Python 3.11 or later, run the [read-only worked example](examples/check-package.py) on a full local checkout of the first package.

```sh
python3 docs/edition/examples/check-package.py \
  sources/Systema-Locorum-Theologicorum-Vol-1-De-N_3926004
```

It uses only the standard library and reads the JPEGs sequentially. Exit 0 means that its checks agree, 1 means findings to review and 2 means it could not finish with this input. It reports counts and a few examples. An exit of 1 is plausible on the original volume 1 files because of the sampled PAGE checksum differences. Keep the report with the inventory and investigate before discarding any copy.

The example assumes this export's directory layout, naming of METS file IDs, first graphic, first PAGE Unicode reading, TEI line pointers and abbreviation choices. It checks XML document order. It does **not** reconstruct PAGE reading order, certify a schema, inspect the printed text or validate coordinates. Adapt a copy and test it on known pages before applying it to other export variants. Use MD5 only to compare historical manifest values. Compute SHA-256 independently for preservation.

For the full conversion perform these additional checks.

- Resolve METS file groups and physical order without sorting page labels. Compare `imageFilename`, image dimensions, file format, page version, actual region order and PAGE `ReadingOrder`. Review anomalies in multi-column pages and text present only at region level. Prefer the reviewed line-level `TextLine/TextEquiv/Unicode` over potentially stale region summaries. Document how alternate readings were selected.
- Reconcile each line to its page, region, zone, text and order in the draft. Keep a machine-readable report of omissions, repetitions, damaged characters, changed tags and deliberate differences. Preserve the literal character stream alongside the comparison with collapsed whitespace. Check the image where they disagree.
- Create one [page-map row](forms.md) per local surface. Link the provider object and canvas separately. Record scan sequence, actual printed label, anomalies and starts of passages. Test line highlights against the image actually served, accounting for cropping, scaling and rotation. Keep the original polygons. Fall back to a page link if geometry differs.
- Compare five to ten representative pages with the scans, including a heading, a marginal citation, Greek or Hebrew, a split word, a paragraph spanning a page, a two-column index and a blank or illustration. Record results by feature and expand the test wherever a rule fails.

## 3. Convert under version control

Use the exported TEI as the first candidate. If regeneration helps, pin the exact [Page2tei stylesheet](https://github.com/dariok/page2tei) revision, XSLT processor, input manifest and parameters in the build record. Compare its output with the supplied TEI before adopting it. These are **trial values for local conversion** and may differ from the web interface.

| Parameter | Trial | Check |
| --- | --- | --- |
| `ab`, `rs` | false | Inspect mapping of block and entity tags |
| `tokenize`, `combine`, `word-coordinates` | false | Preserve boundaries until reviewed |
| `bounding-rectangles` | true | Retain original polygons in PAGE. Try false for exact outlines. |
| `withoutBaseline` | true | Include lines that lack a baseline |
| `withoutTextline` | false | Use only after examining line-free regions for text |
| `unknownAttributes` | true | Inventory custom attributes, then map them into the approved profile |

Keep a conversion log for every exceptional element. Follow [editorial practice](encoding.md) to establish the logical master. Validate the sample and obtain an editorial reading of its outline before expanding. Keep a small regression set fixed for future conversions.

## 4. Prove recovery

Test in a **separate** collection or document using the currently supported import route for PAGE with matching images. Use a duplicate, retain the unmodified snapshot, and record date, software, operator, settings and results. Compare counts, order, coordinates, readings, tags, custom attributes and a known correction after re-export. Test a complete recovery before relying on it for preservation. If a feature cannot be restored, list the missing information and the independent copy from which it can be recovered.

An image upload alone does not establish recovery of transcriptions. Do not promise restoration of internal version history, permissions, model state, comments, tag definitions or workflow statuses. Document those separately. TEI, recovery of a Transkribus project and recovery of a published site serve three different needs.

References · [Transkribus downloads](https://help.transkribus.org/downloading) · [Uploads](https://help.transkribus.org/uploading-files-to-transkribus) · [TEI primary sources](https://tei-c.org/release/doc/tei-p5-doc/en/html/PH.html)
