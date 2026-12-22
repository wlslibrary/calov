[Handbook](README.md) / Reading edition and editorial dashboard

# How to review and publish a correction

**Standard workflow for Volumes I–III and every subsequent volume · Reader 0.7.0**

The reader presents the Latin, English, scans, scholarly notes and references. It attributes the computer-assisted work in About. Internal review instructions and case management belong in the private dashboard. There is no dashboard link in the reader.

## Set up an individual account

The Library administrator manages the Calov team in **Team & submissions**. Each person uses a separate address. A GitHub login or repository invitation does not grant website access. The public reader remains open.

1. Follow the **Cloudflare** link on the team page. Open the **Calov reviewers** policy and add the person's exact address to **Include → Emails**. Save the policy. Keep the administrator policy separate.
2. Add the identical address under **Add an editor**. Choose **Editor** for the usual review workflow. Choose **Publisher** only for someone authorized to make their own corrections public without another person's approval. Only the administrator can change roles, review other people's submitted corrections and manage the publishing connection.
3. Share the editorial dashboard URL privately. The site sends no invitation. Select the email PIN option and enter the address on the team. The Cloudflare account sign-in option is for account members. Editors can work across all Calov volumes.
4. To remove access, remove the person from the team first, then from **Calov reviewers**. The site checks the role on each private request. Already loaded pages may still display content. Private records are retained, so re-adding an address restores its saved work. Check account ownership before reusing an address.

## Review a case

1. Open `/editor/` on the edition hostname using your authorized editorial account. The dashboard starts with flagged cases. Select a volume and subject or search for text, a passage ID or a leaf. The leaf is the export sequence and can differ from the number printed on the page.
2. Read the evidence. **Open in reader** and the comparison link show the cited passages. Use the scan to check the wording. For possible gaps compare another witness. A page-number disagreement alone does not prove a transcription error.
3. Set the status and write a private note. Save the decision. The dashboard shows who saved it and when. Search for an email address to find the latest decisions by that person. **Show previous decision** opens earlier versions recorded since individual access was introduced. A change to the underlying evidence makes the earlier decision stale. The dashboard preserves it for comparison. If another save has intervened, copy your note before reloading and reconcile the decisions.
4. Use **Export JSON** to keep a dated private backup of decisions. The original CSV tables and evidence remain in the private editorial package. The saved decision records in R2 are separate. A resolved case has no automatic effect on the published text.

The initial register has 494 flagged checks and 1,737 routine checks. Several can apply to one passage. The set of 307 former expandable notes is one subset. Draft translations, general annotation candidates and catalog entries have their own evidence tables. A completed queue cannot confer blanket approval on them.

## Change a reading

All volume editors work in the private dashboard with their individually approved sign-in. The dashboard handles the source update and reader rebuild. A GitHub account is needed only for administration.

1. Select a case and choose **Edit text**. You can also open `/editor/text/` and choose a volume and leaf or enter a passage ID. Compare both languages against the scan. Choose **Preview changes** to see the difference in that passage.
2. Choose **Save draft** before leaving the page. It saves the whole working draft privately. You can reopen it later with the same account. Unsaved changes exist only in this tab. Saving a draft leaves the reader and the public repository unchanged.
3. **Editors** choose **Submit for review**. Compare all changes across all volumes, check the confirmation and submit the complete draft. A new save withdraws the submission. If the reader changes before approval, refresh the draft, resolve conflicts, save it and submit again.
4. **Administrators** open **Team & submissions → Review changes**. Check both languages and the linked passages. Choose **Return for revision** to leave the text with the editor, or confirm and choose **Publish corrections**. A changed or withdrawn submission cannot be approved from an old preview. Returning a draft does not send an email.
5. **Publishers and administrators** can publish their own saved drafts through **Publish** in the text editor. They should check every change across all volumes. The public [reading source](../../editions/calov-systema/corrections.json) includes passage identifiers, original wording and revised wording. Keep names, comments and research notes out of the readings.
6. Wait for confirmation. Reload the reader to check the passage, search in both languages, scan and citation. Other tabs keep their earlier revision until reloaded. Save the case decision separately.

### Trace a correction

Open **Private history** to find the signed-in account, affected passages, time, draft reference and publication steps. Use the filter to search loaded activity by account, passage or correction reference. Choose **Show older activity** to extend the search. The administrator sees the whole team. Other accounts see their own events and reviews of their work. For a submitted draft, the record distinguishes the editor from the person who approved publication. The commit link appears when GitHub returns the commit ID. If a response was lost, match the **Correction-Ref** in the GitHub commit message to the private correction reference. The public author is the publishing app. No account directory or private notes are committed. A shared account can identify only the account.

### Correct a mistake or recover an interrupted publication

- **Undo unsaved edits** returns to the saved working text. **Use published text** restores the current reading. Save again to remove that draft change. If every passage matches the reader, saving clears the draft.
- To reverse a published correction, enter the earlier wording or choose **Restore base text**. Compare both languages, save and publish again. This preserves the earlier publication record.
- If two tabs have changed the draft, use **Refresh**. Compare competing readings and choose which to keep. An old tab cannot overwrite a newer draft.
- If publication stops, use **Refresh**, inspect **Private history**, then review and **Resume publication** if offered. An interrupted change can already be in the public source. Retrying checks the exact saved text and avoids a duplicate commit. If the source has changed independently, ask the maintainer to [reconcile the release](cloudflare.md#publishing-and-recovery).
- For marked entities, printed locators, structural or alignment changes, use the full editorial build. The editor protects linked references and original line boundaries.

The incremental rebuild covers the interactive edition, basic HTML view, reading-data export, search and citations. Downloadable base TEI files describe the underlying witness and draft. They exclude subsequent corrections. A complete rebuild with new decision evidence is required for revised base TEI, annotation changes or a new volume. Offline copies reflect the package date.

## Build the next volume

1. Finish any pending publication. Reconcile each editor’s submitted and saved work with that person before changing the base. Back up private decisions and history. Confirm the checkout includes every approved correction before starting the build. Follow the [intake, indexing, bilingual alignment and review checklist](review-3.md). Register the new volume and regenerate the entire private review package. Keep those generated files off the reader. Review all newly encountered task language in `publisher/reader_data.py`. Preserve substantive textual uncertainty and translator notes.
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
node tests/team-ui.cjs
node tests/github-app.mjs
python3 tests/editor-fixture.py
node tests/reader-edition.cjs
```

The [source checker](../../reader/corrections.js) limits short corrections to 240 changed UTF-16 units per language and 32,000 units per field. The versioned source holds up to 300 entries and 900,000 UTF-8 bytes. One incremental publication can introduce changes in up to 15 different reading sections of 32 leaves each. Reconcile accumulated corrections into a new, reviewed base before reaching the total limits. Never reset the source file merely to clear the limits.
