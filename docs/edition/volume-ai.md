[Handbook](README.md) / [Translation](translation.md) / Volume I

# Expand the English and linked index together

The Latin transcription comes from people working with Transkribus. Use it as evidence. The volume publisher carries forward the pilot translations and their passage IDs, then imports English and semantic proposals for additional blocks. The separate [vocabulary and citation pass](volume-entities.md) already supplies provisional links across the volume. An editor can review a translation independently of a proposed link. Never infer editorial acceptance from a successful build.

The private reader reports the coverage of the files actually loaded. The source has 8,896 text blocks. The original English draft covers 61 blocks on nine text-bearing leaves, with a separate record for the blank verso. This leaves 8,835 blocks in 597 initial requests. Each completed request reduces that queue. The total includes headings, marginal notes and page furniture. A leaf with no transcription is outside the English queue. A missing English result says nothing about the presence of a Latin passage.

### Volume I · Review 2

The [first review](volume-01-review-1.json) combined the 61 pilot blocks with 370 more in 22 responses. This [second review](volume-01-review-2.json) adds 8,465 blocks in 575 further responses. All 597 responses are present. The resulting 8,896 drafts cover all 1,331 transcribed positions, with zero human acceptances. The 15 positions without transcription have no invented English. OpenAI Codex produced the additional translations and annotations within ChatGPT. No external model service was used. The versioned responses in this public repository include draft English and notes intended for readers. Keep private editorial deliberations and deployment settings outside Git.

The English TEI version is 0.3.0 with a content fingerprint. Pair it with the adjacent Latin file named `source.xml`. Review headings, margins, repeated catchwords, numbers and lexical fragments in the context of their adjacent passages. A complete queue measures whether a draft exists. Assess fidelity separately, including the syntax of negation, cited objections, conclusions, speech attribution, Scripture numbers, Greek and Hebrew. Where a damaged printed index has a parallel in the body, quote the parallel in a translator’s note and verify the scan before changing the transcription. Compare *Cerinthiani* at `cal-v1-x0166-05` with the entry at `cal-v1-x1337-02`.

Use [the evidence guide](semantics.md) for proposed subjects, merged identities and argument cues. An editor can decide on the English without approving a subject or a personal identification. The full draft has a separate check and [tabular exports](volume-build.md#review-tables). A future accepted-only edition may have gaps and requires its own coverage report.

## Generate work for an AI editor

From the project root with the original TEI export present, run the following commands.

```sh
python3 publisher/volume.py --site-only
python3 publisher/volume_ai.py prepare
python3 tests/test_volume_ai.py
```

The [publisher](../../publisher/volume_ai.py) reads `build-private/volume-data.json` and writes one UTF-8 JSON request per pending group to `build-private/ai-queue/`. Use `queue.json` there as the authoritative job list for this build. Previously generated request files may remain on disk after a response has arrived. Each item gives the filename, input hash, block count and first and last export positions. Those positions differ from both printed numbers and provider scans.

- Assign each file to one approved AI editor. The file contains its instructions, the shared glossary, up to 36 blocks or 6,000 source characters, nearby Latin context, available pilot English at the boundary and existing entity matches. The excerpts before and after a group are for context only. Check adjacent translations when a sentence continues across the boundary.
- Requests include text only. The program sends nothing, uses no credentials and incurs no model charges. Confirm the applicable handling conditions before transferring a request to an external service. Never submit the raw Transkribus package or scans as part of this text task.
- Translate in clear academic English, preserving quotations, polemical force, the order of the argument, titles, numbered distinctions and uncertain readings. Keep the historical claim separate from the translator’s interpretation. Put explanatory observations in the optional note. A suspected transcription error belongs in the correction workflow.
- Identify missing mentions and subject relationships in the same reading. Resolve a proposed identity against the work’s authority list. Reuse an existing ID. When proposing a new identity, supply its kind, label and rationale. Use the same declaration if another packet proposes that same ID. Keep uncertain links out of the text. Collate repeated names and alternate forms across packets before release.

For example, see the [response for printed pages 228–229](../../editions/calov-systema/v01/volume-ai/v01-cal-v1-x0277-01.json). The pilot ended with *dispensa¬* on p. 227. The full reading joins *tione* from p. 228 and assigns *dispensatione* to the earlier passage. The importer checks the original fingerprint and exact suffix before preserving “dispensation” in the English. The next block begins “of grace.” The catchword remains separate.

## Validate and stage a response

1. Store one JSON object with the same filename as its request in a private staging folder. Copy the request’s `packet` and `sha256`. Record the actual tool and model in `agent` and the processing date in `date` using YYYY-MM-DD. Keep operational or confidential information out of the response.
2. Key `entries` by every assigned Latin ID exactly once. Each value has `text` and optionally `note`. Include arrays `new`, `mentions` and `topics`, even when empty. A mention quotes the exact source form with its one-based occurrence number. A topic quotes evidence in the same block and identifies a concept as a main treatment or reference. The importer determines placement and review status.
3. Validate a staging directory containing the proposed files together with existing responses and any decision ledger. Set `--folder` to that directory. On success the importer writes a local English TEI and a review ledger under `--out`. Inspect the diff against the previous build. The command checks source hashes and evidence ranges. Evaluate translation accuracy, historical identities and the quality of the links separately.
4. Keep the validated files in `editions/calov-systema/v01/volume-ai/`. Rebuild from the current checkout. Verify the status on the page, the neighboring text, the citation, index results and the source alignment. Generate a fresh pending list.

```sh
python3 publisher/volume_ai.py verify --folder build-private/incoming --out build-private/check-ai
python3 publisher/volume.py --site-only
python3 publisher/volume_ai.py prepare
```

The ordinary volume build validates all stored responses, including duplicate keys, missing entries, changed source context or glossary, exact evidence, overlapping controls, unknown identities and stale decisions. A failure requires reconciliation against the current request. Never refresh a hash simply to silence a failure. A rejected or deferred item still has a stored response. Reopen it for revision from the ledger rather than waiting for a new job in the pending queue.

## Keep decisions distinct

The private build records counts in `build-private/volume-report.json` and decision targets in `build-private/volume-review.json`. The latter covers the new model responses. The [pilot translation](translation.md) and [pilot annotations](enrichment.md) retain their own ledgers. For additional responses, create `editions/calov-systema/v01/volume-ai/decisions.json` as a JSON array of objects, one per reviewed item. Copy the exact `id` and `sha256` from the review list. Supply `status` as `accepted`, `deferred` or `rejected`, plus `reviewer`, ISO `date` and `reason`. Use only attribution suitable for repository storage. Keep private deliberations separately.

The importer rejects changed evidence behind a recorded decision. Unreviewed English is a draft. A proposed link remains a candidate until reviewed. The private reader omits rejected and deferred items. Preserve old receipts in version control when replacing them. English TEI contains source-linked blocks and translator’s notes for available readings. A missing block receives no invented translation. Publishing requires the editorial, permissions and delivery checks in the [release procedure](releases.md).
