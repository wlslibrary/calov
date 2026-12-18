[Handbook](README.md) / Working forms

# Records to copy for the next volume

These are proposed minimum fields. Replace placeholders before use. Keep private storage locations, contact details, restricted agreements and unpublished deliberations in the appropriate internal records. Link a public summary by ID.

## Intake record

```yaml
work: calov-systema
volume: v01
witness: SUB-Goettingen-PPN787615269
source_commit: "505f958f1543d95d68619cf20ab721f8f2fbfb7f"
transkribus_document: "3926004"
mets_created: "2026-12-17T22:35:19.596+01:00"
snapshot_path: sources/Systema-Locorum-Theologicorum-Vol-1-De-N_3926004
export_settings_record: null
original_zip_inventory: null
sha256_inventory: null
page_count: 1346
exported_line_count: 52899
review_coverage: "See volume-01.md for the sample only"
open_findings:
  - "Reconcile PAGE MD5 differences with original export"
  - "Record disposition of image copies and delivery terms"
restore_test: null
editor: null
```

For a new intake add acquisition time, operator, export settings, correction status by page range, original provider metadata, manifest retrieval date and hash, excluded files, restore test result and responsible reviewer. An absent field means unknown or pending.

## Page map

One row for each local surface. Pair every row with an ordered list of passage and line ranges, including the portion of any paragraph continuing from the previous page. An absent provider canvas ID must remain empty until verified.

```csv
work,volume,surface_id,pb_id,sequence,source_filename,printed_label,provider_id,provider_scan,canvas_id,status
calov-systema,v01,cal-v1-s0001,cal-v1-pb0001,1,0001_p001.jpg,,PPN787615269,,,provider-sheet
calov-systema,v01,cal-v1-s0050,cal-v1-pb0050,50,0050_p050.jpg,1,PPN787615269,49,,landmark-checked
```

These IDs illustrate the allocation convention. Add separate fields for source page ID, size, transform, image checksum, verified-by, date, anomalies and rights record. Preserve Roman numerals, letters and leading zeros in text fields. Distinguish a leaf without pagination from a number not yet checked.

## Stand-off annotation

This **proposed** reading of the [example definition](examples/passage.xml) is for tests only. A passage-level subject assignment needs no invented token offsets. For a mention, include the release, reading stream, exact quoted span, prefix and suffix, and offsets measured in Unicode code points from zero with an exclusive end in the named projection. Include all spans if discontinuous.

```json
{
  "id": "example-annotation-1",
  "layer": "subject",
  "target": {
    "work": "calov-systema",
    "volume": "v01",
    "release": "example-only",
    "passage": "cal-v1-p000001",
    "extent": "whole-passage",
    "evidence": "Theologia est Habitus Practicus",
    "zone": "facs_50_r_18"
  },
  "subject": "example-concept-nature-of-theology",
  "role": "main-treatment",
  "argumentFunction": "definition",
  "evidenceNote": "Compare the marginal Theologiae definitio.",
  "proposedBy": "example-editor",
  "status": "candidate",
  "reviewedBy": null,
  "reviewedAt": null
}
```

For accepted records require a resolvable target, authority release, named responsibility, decision date and evidence. Distinguish annotation method, machine score, editorial certainty and decision status. A token or authority record may be corrected without changing the Latin. Keep the source version it describes.

## Decision or correction

| Required field | Enter |
| --- | --- |
| Identity and scope | Record ID, date, change category, affected work, volume, release, stream, passage, source region and line |
| Evidence | Exact current text, proposed text or policy, image locator, context and competing readings, including any other witness |
| Origin | Reporter or internal ID, manual or machine, run record, tool and model version, prompt revision and input hash as applicable |
| Decision | Accepted, rejected or deferred, reviewer, date, confidence, rationale, second reading where appropriate |
| Impact | Affected IDs, redirects, alignments, annotations, vocabulary, counts, site behavior and migration required |
| Closure | Reviewed diff, commit, tests, public change note and first release containing the decision |

**Open example.** Volume 1, image 0198, printed page 149, PAGE line `tr_1_tl_8`, TEI zone `facs_198_tr_1_tl_8`. The export has *R. Aben Ezr*. Inspect the last letter against the JPEG and compare 0199 and 1296. Record the reading and the authority identification as two decisions. No change to the source is implied.

## Release and deployment manifest

```yaml
snapshot: "<unique work snapshot>"
volumes:
  - id: v01
    source_snapshot: "<capture ID and inventory hash>"
    master: "<tag, commit, TEI path and SHA-256>"
    page_map: "<version and SHA-256>"
    translations:
      - language: en
        tei: "<path, version and SHA-256>"
        agent: "<translator and tools>"
        aligned_to: "<source snapshot, block fingerprints and reading version>"
        glossary: "<version and hash>"
        decisions: "<ledger hash, accepted count and total>"
    annotations: []
    coverage: "<review and availability record by layer>"
authority_release: "<ID and hash>"
schema: "<ODD, generated schemas, TEI version and hashes>"
publisher: "<commit, runtime and dependency lock hash>"
reader: "<commit, version and dependency lock hash>"
search: "<index version, normalization policy and hashes>"
public_base: "<approved persistent address>"
rights_and_credits: "<record by component>"
checks: "<validation and accessibility reports>"
change_log: "<scope, limitations and migrations>"
deployment:
  id: "<unique build>"
  artifact: "<archive ID and SHA-256>"
  inventory: "<relative paths and SHA-256 for every public file>"
  host_config: "<version without secrets>"
  previous_verified_build: "<ID or initial>"
  approved_by: "<responsible editor>"
  deployed_at_utc: null
  live_checks: null
  recovery_test: null
```

Freeze this as a separate record alongside the public archive. Hash the archive **before** attaching its digest to the deployment record to avoid circular hashes. Retain earlier deployment records, including rolled-back builds.
