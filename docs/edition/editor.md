[Handbook](README.md) / Reading edition and editorial dashboard

# How to review and publish a correction

**Standard workflow for Volumes I–III and every subsequent volume · Reader 0.7.0**

The reader presents the Latin, English, scans, scholarly notes and references. It attributes the computer-assisted work in About. Internal review instructions and case management belong in the private dashboard. There is no dashboard link in the reader.

## Review a case

1. Open `/editor/` on the private reader hostname using your authorized editorial account. The dashboard starts with flagged cases. Select a volume and subject or search for text, a passage ID or a leaf. The leaf is the export sequence and can differ from the number printed on the page.
2. Read the evidence. **Open in reader** and the comparison link show the cited passages. Use the scan to check the wording. For possible gaps compare another witness. A page-number disagreement alone does not prove a transcription error.
3. Set the status and write a private note. Save the decision. A change to the underlying evidence makes the earlier decision stale. The dashboard preserves it for comparison. If another save has intervened, copy your note before reloading and reconcile the decisions.
4. Use **Export JSON** to keep a dated private backup of decisions. The original CSV tables and evidence remain in the private editorial package. The saved decision records in R2 are separate. A resolved case has no automatic effect on the published text.

The initial register has 494 flagged checks and 1,737 routine checks. Several can apply to one passage. The set of 307 former expandable notes is one subset. Draft translations, general annotation candidates and catalog entries have their own evidence tables. A completed queue cannot confer blanket approval on them.

## Change a reading

**Edit text** opens `/editor/text/` at the relevant passage. The editor also accepts a volume and leaf or an exact passage ID. Changes in this tab remain local until exported. Save or download them before leaving the page.

1. Compare Latin, English and the scan. Edit the desired wording and use **Preview changes**. Check the paired language and the scope of the passage. A proposal must match both base texts. The editor rejects changed identifiers, unsafe changes to marked spans, stale offsets and incompatible line breaks. A change to a marked entity, printed locator, structure or alignment belongs in the full editorial build with a review of all affected references.
2. **Save corrections.json** prepares the complete versioned [reading source](../../editions/calov-systema/corrections.json). It contains only passage identifiers, volume and leaf, the base texts and amended texts. The deposited witness and the original translation remain intact. The file is public once committed. Exclude comments, reviewer names, unpublished research and credentials.
3. Use **Save to checkout** in a compatible browser to select the matching file in an up-to-date local checkout. Review the diff in GitHub Desktop, commit and push. Alternatively use **Copy JSON** and **Edit on GitHub**, replace the file contents, inspect the diff and commit with the appropriate GitHub account. If your repository requires a pull request, wait for it to merge into `main`. The dashboard has no GitHub write credential. Saving a file locally alone cannot update GitHub.
4. From **Rebuild & publish**, compare the committed version with the live reader. Check every change, including changes by others. Confirm with **Publish to private reader**. The Worker reads the same fixed file again, checks both versions, validates the anchors, rebuilds affected reading records and replaces the active set together. It refuses a changed source or a concurrent publication. If GitHub is unavailable, leave the current edition in place and try again later.
5. Reload the reader and verify the passage, searches in both languages, scan and citation. Mark the case resolved separately. To reverse an edit, restore the base reading or revert the correction source in GitHub and repeat the comparison and publication. Open reading tabs retain their loaded revision until reloaded.

The incremental rebuild covers the interactive edition, basic HTML view, reading-data export, search and citations. Downloadable base TEI files describe the underlying witness and draft. They exclude subsequent corrections. A complete rebuild with new decision evidence is required for revised base TEI, annotation changes or a new volume. Offline copies reflect the package date.

## Build the next volume

1. Follow the [intake, indexing, bilingual alignment and review checklist](review-3.md). Register the new volume and regenerate the entire private review package. Keep those generated files off the reader. Review all newly encountered task language in `publisher/reader_data.py`. Preserve substantive textual uncertainty and translator notes.
2. Use the commands below from the repository root with Python 3.11+ and Node 22+. Each build needs a new output directory. The [Review 3 checks](review-3.md) also apply. For an image-free hosted rebuild, use the documented text-only option. Verify private R2 scans separately.
3. Extend the volume regressions and verify case counts, stable evidence keys and stale decisions. Keep the editor allowlist separate from any future reader expansion. Confirm that each new volume has a working private image route before packaging. Verify the queue, a correction, its reversal and all reader menus under a test identity.
4. Update this guide and the release receipts. Use the [protected deployment procedure](cloudflare.md). Preserve the last working version and the editor decision backup.

```sh
python3 publisher/review3.py
python3 publisher/reader_release.py
python3 -m unittest discover -s tests -p 'test_*.py'
node tests/corrections.cjs
npm install --prefix build-private/test-tools --no-save --ignore-scripts jsdom@26.1.0
export NODE_PATH="$PWD/build-private/test-tools/node_modules"
node tests/editor.cjs build-private/reading/internal/queue.json
node tests/editor-text.cjs
node tests/reader-edition.cjs
```

The [source checker](../../reader/corrections.js) limits short corrections to 240 changed UTF-16 units per language and 32,000 units per field. The versioned source holds up to 300 entries and 900,000 UTF-8 bytes. One incremental publication can introduce changes in up to 15 different reading sections of 32 leaves each. Reconcile accumulated corrections into a new, reviewed base before reaching the total limits. Never reset the source file merely to clear the limits.
