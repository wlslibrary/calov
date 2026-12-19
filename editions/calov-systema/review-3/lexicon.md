# Reading terms and the series concordance

Review 3 keeps local authorities and aligned texts intact. The reader offers
candidate parallels in other volumes. A parallel identifies a shared subject,
person or Scripture locus. It implies no agreement between authors, and a
position introduced in a question may be the one Calov will oppose.

## For each new volume

1. Add `vNN/reading-terms.json` beside the other volume inputs. Use the same
   fields as [Volume II](../v02/reading-terms.json). Give each headword a
   concise English gloss, a note about its use here, a body passage ID and
   its one-based scan sequence. Compare the Latin, draft and scan. Distinguish
   definitions, reports of another writer's position, objections and replies.
   A normalized headword can differ from its inflected form in the passage.
2. Compare the local authority records and examples against
   [lexicon.json](lexicon.json). Under `headings`, each stable key has an
   array containing a preferred label followed by eligible local IDs for
   that kind. Check the referent even when reusing an ID. Record a different
   accepted spelling in `variantLabels`. Never infer identity from a
   surname alone. For example, Fausto Sozzini and Faustus Socinus can be
   compared, while a bare Socinus of uncertain identity stays separate.
3. For a particularly useful comparison, add one passage per volume to
   `examples` under the concept key. For *scientia media* compare the
   question in II, printed p. 516 (`cal-v2-x0535-04`), with the discussion
   under providence in III, printed p. 1152 (`cal-v3-x1191-06`). Each
   specified passage must carry that concept. Other destinations favor
   body passages, main treatments and direct evidence. Where only a
   marginal or index reference survives, follow the link to that evidence.
4. Add selected Latin forms and their plausible English renderings to
   `translationChecks`. The screen compares literal phrases in aligned
   body passages, folding case, accents, common ligatures and spacing.
   Enter inflections separately. A hit anywhere in a draft counts, so the
   screen cannot establish the completeness or accuracy of a translation.
5. Rebuild the entire series with `publisher/review3.py`. The concordance
   runs after local Scripture screening. It requires active annotations,
   counts distinct passage IDs, and excludes withheld records. Scripture
   keys require the same numbering scheme, book and closed endpoints.
   A heading without structured verse data is insufficient. No ranges are
   expanded and no numbering systems are silently harmonized.
6. Review the private output under `series/`. Open the proposed destinations
   in both directions, including any earlier volume that now has new links.
   Record the disposition, reviewer and date in a separate review copy.
   Feed accepted changes back into the source inputs before rebuilding.
   Rebuilding creates fresh tables and does not import reviewer notes.

| File | Editorial check |
| --- | --- |
| `terminology.csv` | Compare each gloss and contextual note with both aligned readings. |
| `concordance.csv` | Examine one example and local identifier per linked volume and key. Counts include topic annotations. |
| `authority-review.csv` | Resolve uncertain names, collisions and references missing structured evidence where possible. Records can remain distinct. |
| `translation-checks.csv` | Assess a rendering outside the comparison list. Retain appropriate variation. |

## Initial wording checks for Volumes I–III

These four drafts merit a contextual decision. The screen changes no wording.

| Passage | Point to check |
| --- | --- |
| `cal-v1-x0822-03` | In *articuli fidei* the draft leaves “of faith” implicit before “necessary to faith”. Check whether the sense remains clear. |
| `cal-v2-x0278-03` | “Divine nature and essence” uses one adjective for the coordinated nouns. |
| `cal-v3-x0805-03` | Compare “future contingencies” with “future contingents” elsewhere for *futura contingentia*. |
| `cal-v3-x0853-06` | In “divine glory and essence” the adjective again has scope over both nouns. |
