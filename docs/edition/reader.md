[Handbook](README.md) / Reading and citing

# Reading and citing the *Systema*

A seminarian following an argument should be able to read for twenty minutes without seeing an editorial tag. A scholar checking a disputed abbreviation should be able to open the corresponding image, inspect the reading and copy a citation without losing that sentence.

## Open the Volume I review copy

The [volume build](volume-build.md) starts at printed page 1. Select the page number and try *scan 49* or *leaf 50*. The asterisk identifies an inferred Göttingen number. Use the [page map](pagination.md) when a printed label repeats or appears inconsistent. **With English drafts** locates leaves containing translated blocks. **About** reports coverage and offers the two TEI files and reading data.

In the standalone copy choose **View → All three** and use **Scans** to connect the local JPEG folder for the session. The hosted design uses protected on-demand images. For a basic reading without JavaScript, open `read/0050.html` in the generated site. The remaining design goals include coordinated navigation across volumes II–XII when available.

### Check an English reading or a subject

- Open **About → Browse translator’s notes**. Search for *Visiones meas*, select its passage and follow the dagger in the English pane. Use **Notes** to return to the filtered list. These notes belong to the translation. Printed marginal notes remain part of the historical text.
- In **Search**, select **English** and try *sanctify us in your truth*. Choose an argument role with an empty query to browse all its candidates. A role in English describes the corresponding Latin evidence. Verify the speaker in the surrounding paragraphs.
- In **Index**, look up *implicit faith*. Compare occurrences and discussions. Inspect **Related concepts** and return to the first entry. Compare the more general heading for faith. The same Latin words can support both records. See [semantic evidence](semantics.md).
- Test the narrow display, the two- and three-pane views, repeated passage links and search after navigating to the final index. An English block can begin or end in mid-sentence where the text continues on a neighboring leaf.

## Start with the argument

- At the work level, offer **Read**, **Search all volumes**, **Browse indexes**, **About** and **Downloads**. Show the twelve volumes in order with dates, scope, review status and availability. Offer a resume link stored locally, with a clear option to forget it.
- Open a passage link directly at the text. Start volume links at a compact contents page with explicit links to title page, preliminaries, first substantive section, indexes and errata. Keep every leaf accessible without making readers scroll through the preliminaries.
- Use a collapsible outline with a visibly distinct style and proper heading level for each depth. Show the current path, previous and next section, jump to printed page or scan, and return to the search hit. Preserve original numbering. Supply editorial navigation labels in brackets when the print gives none.
- Keep marginal material next to the relevant text via unobtrusive note markers and an expandable notes area. Separate original notes, editorial comments and later translation notes. Let readers show page boundaries, lineation and highlighted entity classes individually. Default to continuous paragraphs. Keep running heads, catchwords and signatures out of the ordinary text flow.
- On a term or reference, offer the exact form, identification, explanation, evidence, uncertainty and **Find throughout the Systema**. Show alternatives for unresolved identifications. Work with focus and click as well as touch. Closing a note returns focus to its marker.

## Compare witnesses and readings

| Pane | First release | Behavior to preserve |
| --- | --- | --- |
| Latin transcription | Default, readable on its own | Switch between continuous and line-aware display. Show edited readings, original forms and uncertainties on demand. Copy the selected reading with its mode identified. |
| Facsimile | Beside the Latin when delivery is verified | Zoom, pan, fit width, reset and go to the original record. Highlight a line only when coordinates are reliable. Otherwise indicate the page. |
| English | [Complete AI draft for transcribed blocks](volume-ai.md) with [editorial review](translation.md) | Keep accepted and draft readings distinguishable. Show language, translator, revision, editorial status and uncovered passages. Never fill gaps automatically. |

Allow **any one, any pair, or all three simultaneously** on a sufficiently wide display. Allow reordering, resizing with keys or pointer, equal widths and reset. Offer each pane a follow switch and a single “Bring panes together” action. A pinned image must stay put while the user reads ahead. On narrow screens use named tabs with the same passage and an optional stacked comparison. Keep controls available at high zoom.

Use the passage ID as shared position. On explicit navigation or a change of leading passage, update following panes once without stealing focus. For a paragraph crossing pages, follow the visible page milestone or selected line. Let the image pane select the first corresponding passage, with a choice at ambiguous boundaries. For a blank page keep the previous text position and say why. A translation can cover parts of several paragraphs or leave a gap. Use an explicit many-to-many alignment with review status. Never align by scroll percentage.

The local review reader opens Latin and English together on wider screens. **View → All three** adds the facsimile. Choose **English** to switch on a phone. On page 1, **Show opening lines and page furniture** and **Hide opening lines and page furniture** control both readings. **Aa** keeps the same state. Test the round trip from each pane, including after a search for an opening line. Use the actual English for the three-pane test. Reading, copying, citing and normal navigation must continue to work during a failure of image delivery, search or JavaScript.

## Reader checks for every edition

The Volume I pilot supplies repeatable examples. Exact result counts in the table apply to the ten-page pilot. For the full edition check the same passages and compare totals to its own records. Keep these cases when revising the shared reader. For each new volume or work, add equivalent examples drawn from its own text and record the passage IDs, expected forms, results and image locations. Fix display errors in the shared renderer or the build transformation. Preserve the TEI evidence and its line and page references.

| Feature | What to preserve | Test on each build |
| --- | --- | --- |
| Divided words | Build the continuous reading once for display, copying and search. Keep line offsets and scan coordinates separately. Merge equivalent styles across a nonbreaking line boundary. Limit language and italic formatting to their TEI elements. | In continuous view, browser Find must select all of *cognitionis*. Copy it into a plain text field. Click each half and check the two scan lines. Toggle **Lines** twice. Repeat with italics enabled. Test the page join in *exponitur* on pages 149–150. |
| Linked phrases | Give each marked occurrence one focusable control. Place styling, printed breaks and search highlights inside it. Keep distinct occurrences of the same concept. Review competing or overlapping targets before display. | On page 1, tab through both occurrences of *salutem aeternam*. Each gets one stop and one accessible name. Activate either with Enter or Space. The concept has two passages. Repeat with **Lines** on and with a search highlight on part of the phrase. Also check a printed reference. |
| Index | Search labels, recorded variants and attested forms together. Combine the search with the type filter. Count distinct records, show matching forms and preserve the filters on return. Keep the printed indexes separately reachable. | Type *salut*, *salutem* and *Matt 16:17*. Verify two concepts, one concept and one Scripture range respectively. Try a mismatched type, an empty result and **Reset**. With more than 50 entries, try **Show more** and find an entry beyond the first batch. |
| Dropdowns | Use a shared native select with room between the longest label, the arrow and the border. The current style reserves 40 CSS pixels at the right, including a 16-pixel arrow inset 12 pixels from the edge. Restore the system arrow in forced colors. | Open **Eternal salvation**. Inspect **All linked passages** and **Passing references** at desktop width, 320 CSS pixels and 200% zoom. Ensure labels remain legible, the arrow is centered vertically, controls can wrap and keyboard selection works. Repeat for search and index filters. |

Run the [checkout tests](../../README.md#verify-a-checkout) and open `build-private/reader-check.html`. The page exercises the generated ten-page reader in the browser. Repeat the controls on the [full volume](volume-build.md#verify-the-build), including a result beyond the first 50 entries and a page with no English. Check browser Find manually where the browser lacks the scripted Find function. Then test the private image copy against the scan. Record the browser, viewport, software revision and any failures with the release review. Add a failing example to the tests whenever a reader reports a new defect.

Browser Find sees the displayed text. **Lines** intentionally restores printed divisions. The reader’s **Search** uses the continuous reading across the selected pages. **Index** searches only the supplied authority records, so an empty index result cannot establish that a word is absent from the text.

## WLS visual and accessibility practice

Carry forward the temporary Essay File's midnight blue `#002140`, paper `#f7f6f0`, ink `#193640` and underlined teal links `#105f5b`. Use light gamboge `#f6c979` for selection with dark text and brilliant orange `#f7941e` for restrained accents. Start with a Georgia-like text face, an Inter-like interface, generous margins, roughly 65 characters per line and adjustable type size, leading and contrast. Test actual polytonic Greek, Hebrew points and early printed Latin glyphs. Supply licensed fallback fonts and mark language and direction on the relevant runs.

Target [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/). Give panes named landmarks, visible focus, skip links, a logical focus order and buttons as alternatives to dragging. Announce results without reading every scroll update. Include text equivalents for significant image content and an adjacent transcription link. Check contrast, keyboard-only use, a screen reader, reduced motion, a narrow phone, 200% zoom and reflow at 320 CSS pixels. Verify bidirectional copy/paste. Print a clean passage or section with notes, source pagination, citation and release. Label any pagination added by the print layout separately.

## Translation and usage

Open a dagger for a translator’s note and a superscript number for a printed marginal note. The English pane shows available translations on the selected page. Check the coverage before drawing conclusions from an English search. Selecting a block aligns the other text and the source block’s first line. Use the Latin for exact line positioning. The language selector in Search keeps English phrase results separate from source-language indexes. Choose **Cite → English** for a versioned translation reference.

## Two kinds of links

**Cite this passage** gives a permanent ID and frozen edition reference. Copy plain text or export structured bibliographic data (CSL-JSON or RIS with a passage locator). Include the author, work, historical volume and imprint, printed subdivision and page when present, passage ID, responsible digital editors, publisher, edition release, durable version link and access date. Cite the translator and version separately for translated words. A facsimile citation also identifies the holding library, shelfmark, scan or canvas and provider link. Include a DOI only once registered.

> Abraham Calov, *Systema locorum theologicorum*, vol. 1 ([verified imprint]), [division], [printed page or unnumbered leaf], [passage ID]. Digital edition, ed. [names], Wisconsin Lutheran Seminary Library, [edition release], [version URL] (accessed [date]).

**Share this view** adds layout, optional query, selected reading, passage and current image. Keep query sharing opt-in. Browser Back must restore the previous result set, scope and position. Provide “Report a correction” with the passage, release and source locator prefilled. Offer a non-GitHub route approved by WLS. Keep correspondence private.

## About pages to ship with the edition

### How the text was made

Before using the following first-release wording, confirm which steps have been completed for each section.

> People transcribed this text with the help of Transkribus. The edition preserves their work alongside links to the printed pages. The reading view follows Calov’s argument across page and line breaks. You can inspect the page image and see where an editor has supplied, expanded or questioned a reading. The coverage table identifies which sections have been checked against the print.

Describe the human transcription, any recognition model actually used, correction and verification separately. Explain the AI steps already performed on the files, including encoding, named entity recognition, term and topic analysis and linking. Identify the [run, coverage and human review status](enrichment.md). State separately whether the later AI transcription check has taken place. After a reviewed batch, add wording such as “For [sections], [tool and version] proposed possible transcription errors. [Editors] compared the proposals with the images and decided which changes to accept.” Give dates, scope, unresolved issues and a change log. Distinguish transcription review, automatic entity proposals and translation. Never imply that an unrevised part has been checked.

### Sources, credit and reuse

Name the precise impression and copy, with [Göttingen credit and source links](volume-01.md), lacunae, substitutions and page discrepancies. List contributors by name as agreed, role, volume or section, dates and optional ORCID. Include transcribers, correctors, subject reviewers, translators, data editors, developers, supporting institutions and funders. Credit software separately. State terms for images, text, editorial work, metadata, code and datasets separately.

### Technology, research and help

Explain the path from Transkribus and PAGE through TEI to HTML, image links, indexes and data releases. Link the repository, encoding decisions, search fields, coverage, downloadable files with checksums, known limitations, citation instructions, accessibility statement, privacy practice, corrections channel and release history. State whether another service receives requests when an image loads.

## Designs to test against

| Reference | Adaptation for WLS |
| --- | --- |
| WLS Essay File and earlier TEI publishing work | Quiet navigation, exact source XML and separate reading outputs with checksums. Keep a clear route back to the original. |
| Brelochs *Practica* review | Put evidence and alternatives beside a disputed reading, with a filterable review list for editors. |
| [TEI Publisher](https://faq.teipublisher.com/general/no-content/) | Test real nested divisions and configurable transcription/translation targets. |
| [Cambridge Digital Collection Platform](https://cambridge-collection.github.io/tei-data-processing-overview.html) and [Casebooks](https://casebooks.lib.cam.ac.uk/searching/what-am-i-searching) | Generate viewer data from TEI and tell readers exactly which text and editorial fields a search covers. |
| [EditionCrafter](https://editioncrafter.org/guide/) | Pilot its static outputs and independent third pane. Verify synchronized following, accessibility and cross-page reading before adopting any component. |

A successful trial lets a reader move from a concept across volumes to the relevant sentence, compare it with an image, cite it, then return to the same search. See [discovery tests](discovery.md).
