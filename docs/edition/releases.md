[Handbook](README.md) / Change and release procedure

# Keep the text, evidence and published site recoverable

The answer to “What did I read?” must survive a new transcription, a corrected identification, a change of host and a redesigned reader. Use a versioned master for each volume and a release manifest for each public combination of text, data and software.

## Version each thing that changes

The following names are illustrative. No tags have been created by this handbook.

| Object | Example | When it changes |
| --- | --- | --- |
| Export snapshot | `3926004-2026-12-17` plus path, commit and SHA-256 inventory | Each new export gets a distinct record. Never replace earlier evidence. |
| Latin master | `calov-v01-text-1.0.1` | Any released reading, structure or editorial metadata change. Keep a TEI change entry and Git diff. |
| Translation | `calov-v01-en-0.1.0` | Track independently with the Latin revision used and alignment version. |
| Analysis | `calov-v01-annotations-0.2.0` | Updated links, coverage, linguistic run, discourse decisions or corrected spans |
| Shared vocabulary | `theology-0.3.0` | Added concepts, mappings, revisions, merges or deprecations |
| Software and contracts | `reader-1.1.0`, `publisher-1.0.2`, `schema-1.0.0` | Rendering, build logic, dependency, data format or profile changes |
| Work snapshot | `calov-2027-01-15.1` | Exact ordered selection of volume, translation, authority and data versions searched and cited together |
| Deployment | `build-2027-01-15.2` | Every published artifact, including a style-only rebuild of unchanged scholarship |

Use major numbers for incompatible changes, minor numbers for added coverage or capabilities, and patches for compatible corrections. Document substantive editorial changes in words even for a small patch. Version zero indicates provisional status. Never silently move a published tag, silently replace a download, or silently revise search results attached to a snapshot. When a bug changes results, release a corrected index and new snapshot. A styling-only deployment can retain the same text and corpus versions.

## Ordinary corrections

1. Open a change record with edition, passage, source page and line, exact current reading, proposal and evidence. Classify transcription error, printed error, interpretation, structure, entity identification, translation or software. Keep confidential reports outside the public repository.
2. Work on a short-lived branch. Review the image and adjoining passage. Update the authoritative layer and the [decision record](forms.md), with editor, date and reason. Use `revisionDesc` for master changes. Use a human-readable comparison with the preceding release, including supposedly unchanged passages. Keep mass formatting separate.
3. Run schema, source, link, reading and search checks. Review the rendered comparison and obtain the relevant editorial or technical review. Merge the accepted change. Rebuild every affected derived file. A change in identity can affect more than one work.
4. Preserve an existing ID when the passage remains the same. On a split, keep the old address as a landing page with all successors and the previous text. On a merge, resolve each former ID to the new passage with context. Mark withdrawals and reasons. Never reuse retired IDs. Keep the frozen historical version available where permitted.
5. Re-anchor dependent ranges by stable passage and exact quotation with surrounding context. Recheck page links, claims, citations, word IDs and translations. If several or no spans match, mark the record stale for review. Exclude unverified remappings from published counts.

## AI enrichment during initial production

Version the [post-transcription AI work](enrichment.md) separately. Keep the input fingerprints, instructions, tool, date, candidate records and human decisions together. Recheck the batch after any source or reading change. A routine rebuild reuses the recorded output. Verify that only accepted annotations appear in the reviewed public layer.

## Translation during initial production

Prepare English alongside the AI annotation run. Verify the [separate TEI and ledger](translation.md) independently. Retain the exact translator, source and glossary versions. Test the reader with an accepted subset and with zero acceptances. Confirm the filtered bundle cannot expose the draft TEI, even after a previous unfiltered build in the same directory. Check language-specific citations and the page furniture toggle in both panes.

## Later AI-assisted transcription review

Schedule after the initial edition baseline. Preserve the earlier text as a citable version. For this distinct correction pass, ask the model to **propose a bounded difference** that a person can inspect.

- Select a stratified pilot with known difficult readings, ordinary text and clean controls. Check whether images or text may be submitted to the chosen service. Record model and version, date, allowed inputs, instruction revision, parameters, comparison data and output hash. Preserve actual outputs where permitted. An identical rerun may vary.
- Provide the relevant line, adjacent context, source locator and, when permissible, an image crop. Require exact source text, proposed reading, category, evidence and uncertainty. Permit “no change” and abstention. Keep orthographic modernization, translation, completion of lacunae and doctrinal paraphrase outside this correction task.
- Queue each suggestion in a separate record. Reject a patch if its starting version or expected string differs. A human reviewer compares the image, context, errata and any cited witness. Log accept, reject or defer with a reason. Obtain a second reading for disputed or consequential changes, especially negations, numerals, Scripture, Greek, Hebrew and theological distinctions.
- Check a random sample of untouched lines as well as flagged ones. Measure accepted correct proposals, false positives, missed errors and new errors by feature, with time spent. Compare against independent human readings. Stop or narrow automation if it introduces systematic changes.
- Apply only accepted changes in small reviewable batches. Keep rejected suggestions for evaluation. Rebuild and publish scope, human responsibility and change history on About. A model run alone cannot raise a section's review status.

## Release checklist

- [ ] **Evidence.** Freeze the input commit and SHA-256 inventory. Reconcile source pages and text. Resolve or explicitly document discrepancies, missing leaves, supplied passages, known defects and limits of review.
- [ ] **Editorial checks.** Validate well-formed XML, pinned RELAX NG and Schematron. Check ID uniqueness, page and line targets, authority references, languages, printed labels, headings, notes, join rules, choices and reading order. Review samples against images.
- [ ] **Reader checks.** Test the [reader](reader.md) with keyboard, screen reader and phone. Compare adjacent pages, three panes in the test environment, missing translations, lost image access, print, downloads and both kinds of links. Verify passage and query links from the previous release.
- [ ] **Reader regressions.** Run the [shared reader checks](reader.md#reader-checks-for-every-edition) on each changed work. Verify divided words, one link per occurrence, filtered index results and dropdown spacing. Record the examples and browser results. Keep new regression cases with the tests.
- [ ] **Discovery checks.** Run the [synthetic cases](examples/search-cases.json), real volume checks, a no-result query and a simulated failed volume. Reconcile counts to the underlying records and confirm that candidates, fixtures and private fields are excluded.
- [ ] **Permissions and credit.** WLS confirms Göttingen's exact requirements and obtains permission if needed before publicizing the resource. Record separately the disposition of the existing public repository images, future website delivery and any download or redistribution. Review licenses and credits for every output. Confirm About matches the work actually completed.
- [ ] **Build.** Build twice from the same locked inputs in clean environments. Compare hashes, investigate differences and isolate unavoidable variable timestamps. Review the served file list, total size, transfer and data version consistency. Archive the exact generated files even if they can be rebuilt.
- [ ] **Preserve.** Store a signed-off [manifest](forms.md), tagged sources, dependency locks, generated site, search data, public downloads, redirects, host configuration without secrets, validation reports and change log with durable checksums. Record where restricted inputs can be recovered. Keep a second independent copy. Do not depend on temporary CI artifacts or host history.
- [ ] **Publish and verify.** After approval deploy only the archived public build. Check live passage, search, translation status, image fallback, downloads, version labels and checksums. Record deployment ID, timestamp, operator and prior known-good build. Announce coverage and limitations.

## Recovery and maintenance

For a site regression, restore the last verified complete artifact, including its own manifest and search indexes. Reset the current release pointer, invalidate stale current references and test representative links. Keep the failed build, record the incident and issue a new build after correction. For a scholarly error, preserve the released record and publish a documented superseding version. Use an explicit withdrawal notice if an output must be restricted.

Before a new release, rehearse restoration to a clean local directory without access to production services. Compare hashes and open a citation and query under the old base path. Check external links and images at each release, review dependencies and accessibility periodically, and repeat the archive restore at least annually as a proposed WLS practice. Assign a named custodian and deputy for repository, domain, credentials, archive, vocabulary and continuity. Record handover steps privately.
