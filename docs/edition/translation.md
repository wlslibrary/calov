[Handbook](README.md) / [AI enrichment](enrichment.md) / Translation

# Translate while processing the edition

**Volume I · English 0.1.0 · 18 December 2026 · AI draft pending human review**

The English serves readers who want to follow Calov’s argument and scholars checking the Latin. People made the transcription with Transkribus assistance. OpenAI Codex (GPT-6) generated the English and translator’s notes. WLS has recorded no editorial acceptances yet. The [English TEI](../../editions/calov-systema/v01/translation.en.xml) and [Latin TEI](../../editions/calov-systema/v01/source.xml) have independent revisions. The Latin header describes the original transcription snapshot, before English was added.

## Read the pilot

On a wide screen Latin and English open together. On a phone **English** switches languages. Use **View** for English alone, a two-pane comparison, or **All three** with the local scans. Select a passage in either language to locate its counterpart. Selecting a word in Latin indicates the corresponding source line. English points to the beginning of its source block. Some blocks occupy much of a page.

- Superscript numbers open the printed marginalia. A dagger (†) opens a translator’s note. **AI draft** opens the translation history and working glossary.
- Choose **Show opening lines and page furniture** at the end of page 1. **Hide opening lines and page furniture** appears above the restored lines. Both actions update both languages and the **Aa** setting. Other leaves with only running heads or catchwords use the shorter **Show page furniture** label.
- In **Search** select Latin or English. Try *practical habit*, *knowledge of salvation*, or *predestination*. Searches include marginalia unless restricted. They exclude running heads, catchwords and translator’s notes. The **Index** still identifies evidence in Calov’s text. English phrase counts measure the translation.
- Choose **Cite → English** for the Latin anchor, English identifier, version, agent and review status. **About → English TEI** downloads the working translation. Save **Latin TEI** in the same directory as `source.xml` so the relative pointers resolve.

## Establish a consistent translation

1. Read the surrounding argument and its marginal headings before translating a block. Preserve who speaks, the force of a question, qualifications, logical connectives and the difference between a view Calov reports and his own judgment. At p. 227, willingness to subscribe on a stated interpretation is different from signing.
2. Write clear contemporary academic English. Break up long periods where the reasoning stays intact. Preserve a technical term where a paraphrase would erase the distinction. The opening definition retains *habitus practicus* as “practical habit.” Its note explains “habit” as a settled disposition that equips a person to act. Compare the archetypal and ectypal distinction on p. 2.
3. Consult the [shared working glossary](../../editions/calov-systema/glossary.en.json). Record the sense in context. A single Latin form can need several renderings. In particular, distinguish faith from good faith in keeping a promise. Treat glossary choices as proposals for reuse across volumes, with separate evidence for another author.
4. Preserve Greek and Hebrew expressions when they are the subject of discussion. Give a gloss. Explain significant regularizations and uncertain readings in notes. Preserve the numbering and extent of biblical references, including open ends. Use conventional English book names and modern numbers where the reference is clear.
5. Preserve incomplete passages, page transitions, printed indexes and corrections. At pp. 149–150 translate *exponitur* only once. At p. 150 retain the reference to Isaiah 67:3 and explain the printed correction to Psalm 67:3. The translation supplies no missing page. A blank leaf has a page link and a space marker.
6. Give translators’ observations their own notes. The English may flag an apparent discrepancy between the supplied transcription and the image. Submit any proposed Latin change through the [textual review process](releases.md). Never insert a correction into the transcription through the translation workflow.

## One preparation and verification cycle

The integration uses a single AI work packet with two outputs. It works offline after the AI has returned its files. Running the Python commands alone does not generate a translation or contact an AI service.

1. Run `python3 publisher/enrich.py prepare`. Inspect `build-private/annotation-input.json`. The annotation task sees 42 reading blocks. The English task sees all 61, including 19 blocks of page furniture. Both use the same Latin source hash. The English section supplies its own [instructions](../../publisher/translation-task.md), evidence, block order and glossary. For this pilot, the existing annotation run was retained and the English added against that same snapshot.
2. In the same AI processing assignment, return candidate entities and links to `build-private/proposals.json` and an English response to `build-private/draft.json`. Use the English section’s own `input` in the latter file. Follow both output contracts separately. When adding just a translation to a verified batch, omit the proposals argument.
3. Stage a new pair with the command below. It validates both layers, writes `build-private/annotation-review.json` and assembles `build-private/translation.en.xml`. The tracked edition stays unchanged. An ordinary `python3 publisher/enrich.py verify` checks the existing files.

```sh
python3 publisher/enrich.py verify --proposals build-private/proposals.json --english-draft build-private/draft.json
```

4. Check the staged diff against the Latin and images. Validate the XML with a pinned TEI P5 schema. Retain the agreed working draft under `editions/calov-systema/v01/` in Git. Keep source, translation, glossary, annotations and software changes distinguishable. Rebuild with `python3 publisher/build.py --offline`. The [tests](../../tests/check_english.py) exercise the same pipeline on temporary data.

## Review and update

The pilot has one English block per source block. Each `ab` has an English ID and `corresp="source.xml#…"`. A separate translator’s note points to that English ID. The 11 original marginal notes each have their own translation. The page map covers all ten leaves. Generalize the alignment table before adopting split or merged translations.

- The publisher compares the Latin block, placement, role, marginal attachment and source ID to each stored fingerprint. A changed reading stops the build and identifies the affected blocks. Inspect their neighbors and thematic parallels too. A change to the overall Latin file, task or glossary also requires reconciliation. Never refresh a hash to bypass review.
- A reviewer records the exact `id` and `sha256` from `translationQueue` in the [English decisions ledger](../../editions/calov-systema/v01/translation-decisions.json), plus `status` (accepted, rejected or deferred), `reviewer`, ISO `date` and `reason`. The decision covers both text and translator’s note. Keep annotation decisions in their own ledger. A changed translation or source reading invalidates the old decision. Preserve its history in Git and review the revised item anew.
- Increment the English version independently and record substantive decisions. Preserve unchanged passage identifiers. A private build shows drafts and accepted portions. Rejected or deferred portions remain outside the reader. A `--reviewed-only` build includes only accepted translations and annotations and omits the complete draft TEI and provisional glossary. With no accepted English it offers Latin only. This switch does not grant publication clearance.

Before scaling, have a Latinist and a theological editor assess the definition, original-language citations, numbered proofs and attributed claims. Compare the same terminology across later volumes. Record exceptions and release a reviewed coverage statement with the reader.
