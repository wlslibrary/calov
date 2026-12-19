"""Project a complete review onto the private reader after writing editorial exports.

Only the study apparatus is edited here. Never apply reader_note to the witness,
English draft, quoted evidence or anchor text. Source records stay in the review.
"""
from functools import lru_cache
import re


# These phrases are editorial instructions in the pinned apparatus. Match them
# literally, preserving neighboring observations, Greek, references and quotations.
_OMIT = (
    'Check the wording on the target page.', 'Check against the scans.', 'Check against the scan.',
    'Human verification pending.', 'Verify both scans before emending.',
    'Check the scan before applying the correction.', 'Verify before emending.',
    'Compare the printed references before adopting a correction.',
    'Check the reference in context.', 'Check the printed numbering.',
    'Check its use in the surrounding argument.', 'Check the context.',
    'Check the image.', 'Check the scan.', 'Check both images.', 'Check against the print.',
    'Check against the scan and cited passage.', 'Check against the German passage.',
    'Verify both against the images.', 'Verify before adopting a correction.',
    'Check this reading before quotation.', 'Compare the image before harmonizing them.',
    'Compare the scan and the source before emending.', 'Check both pages before applying this reading.',
    'Check the wording against the scan.', 'Check the last letter against the image before deciding on a correction.',
    'Verify its relationship to the printed text.', ' pending comparison with the scan',
    ' and calls for review', 'Retain the printed order pending comparison with the body.',
)
_WORDING = {
    'Check the Latin, English, references and errata against the scans before approval.':
        'The readings and links are provisional.',
    'Check the Latin, English, references and the supplied catchword on leaf 978 against the scans before approval.':
        'AI also supplied a catchword on leaf 978. These readings are provisional.',
    # Remove scope restrictions inherited from the earlier sample pages.
    'The following page is outside the pilot.': '',
    'continues beyond this selection.': 'continues on the following page.',
    'continues beyond the selection.': 'continues in the surrounding text.',
    ', outside this selection.': '.',
    # Link descriptions and index entries
    'Proposed destination from the printed page number.': 'The link follows the printed page number.',
    'Proposed from the wording.': 'The link follows the wording of the question.',
    'Proposed location.': 'The location is approximate.',
    'Proposed reference in the numbering as printed.': 'The reference follows the printed numbering.',
    'Identity requires review.': 'The identity is uncertain.',
    'Its historical context requires review.': 'The historical context is uncertain.',
    'Compare the surrounding argument before assigning a sense.': 'The sense depends on the surrounding argument.',
    'Read the question and its argument before assigning a position.': 'A heading can describe a position Calov disputes.',
    'Compare Calov’s usage before inferring identity, membership or agreement.': 'Its use alone does not establish identity, membership or agreement.',
    'Verify the person and the attribution in the passage.': 'Both the identity and attribution are tentative.',
    'Check the form of the name against the source.': 'The form of the name is uncertain.',
    'Check abbreviated and disputed attributions.': 'Abbreviations can obscure the attribution.',
    'Check whether the form identifies a location or an affiliation.': 'The wording may indicate an affiliation.',
    'Verify which version of the work is in view.': 'The version is uncertain.',
    'Verify the attribution and distinguish namesakes.': 'Namesakes can make the attribution uncertain.',
    'Identification and dating require review.': 'The identification and date are tentative.',
    'Check the council and the historical attribution.': 'The attribution is tentative.',
    'Thematic candidate supported by the quoted phrase.': 'Possible theme of the quoted phrase.',
    'require separate review.': 'are both uncertain.',
    'Check the spelling of the adjective in the source.': 'The spelling of the adjective is uncertain.',
    'The edition remains to be checked.': 'The edition is uncertain.',
    'Check whether the numerals indicate councils rather than pages.': 'The numerals may designate councils.',
    'Check the conjunction immediately before novissimorum.': 'The conjunction may be the one immediately before novissimorum.',
    'Check Corpus in this expression, distinct from corporis Christi in the biblical quotation.':
        'The intended word may be Corpus here. The biblical quotation has corporis Christi.',
    'Check the first citation and distinguish the following Isaiah reference.':
        'The erratum appears to concern the first citation. A separate reference to Isaiah follows.',
    'Check the abbreviated reference.': 'The abbreviated reference is uncertain.',
    'Verify the Greek accents and compare the exported inqult with the apparent print inquit.':
        'The Greek accents are uncertain. The transcription has inqult where the print appears to read inquit.',
    'Verify the name against the line division in the main text.': 'The name is tentative in light of the line division.',
    'Verify the Greek.': 'The Greek is uncertain.',
    # Translator notes
    'The English keeps the transcribed forms for review.': 'The English keeps the transcribed forms.',
    'The wording deserves comparison with the witness, especially in this context.': 'The wording is uncertain in this context.',
    'The wording deserves comparison with the image.': 'The wording is uncertain.',
    'should be checked against the image.': 'are uncertain.',
    'and should be checked against the scan.': 'and the reading is uncertain.',
    'and warrants checking against the scan.': 'and the reading is uncertain.',
    'The Greek spelling should be checked.': 'The Greek spelling is uncertain.',
    'should be checked.': 'remain uncertain.',
    'Several merit checking, particularly': 'Several are uncertain, particularly',
    'and need verification.': 'and are uncertain.',
    'and require checking against Augustine.': 'and are uncertain.',
    'call for comparison with the source.': 'are uncertain.',
    'is also worth checking against the verse number given here.': 'may raise a question about the verse number given here.',
    'awaits identification.': 'is unidentified.',
    'is left for verification.': 'is tentative.',
    'may warrant checking the reading.': 'makes the reading uncertain.',
    'and needs checking against the facsimile.': 'and is uncertain.',
    'Check the scan for a possible missing negation.': 'A negation may be missing.',
    'suggest checking for': 'suggest the possible reading',
    'Check the section and thesis numbers against the scan.': 'The section and thesis numbers are uncertain.',
    'Verify the negative in the witness.': 'The negative is uncertain.',
    'Check ‘annatis’ against the scan.': 'The reading ‘annatis’ is uncertain.',
    'Check Exodus 24:20 and Deuteronomy 17:18 in particular.': 'Exodus 24:20 and Deuteronomy 17:18 are uncertain.',
    'Check especially Ecclesiastes 12:13, Isaiah 5:26 and 53:1, Daniel 2:43, and the missing page after Ezekiel 36:25.':
        'Ecclesiastes 12:13, Isaiah 5:26 and 53:1, and Daniel 2:43 are uncertain. The page number after Ezekiel 36:25 is missing.',
    'Check the pairing of Micah 5:2 with ‘a lofty mountain’ and the reference to Moses’ seat under Matthew 22:2.':
        'The pairing of Micah 5:2 with ‘a lofty mountain’ and the reference to Moses’ seat under Matthew 22:2 are uncertain.',
    'Check the image for ‘oves meas’ (my sheep).': 'A possible reading is ‘oves meas’ (my sheep).',
    'Check this attribution against the several passages citing Eusebius.': 'The attribution is uncertain in light of several passages citing Eusebius.',
    'and warrant comparison with the cited texts.': 'and are tentative.',
    'Check the citation separately.': 'The citation is tentative.',
    'Check the references, particularly Baruch and Wisdom, against the printed page.': 'The references to Baruch and Wisdom are particularly uncertain.',
    'Check the reference to Baruch, where the wording resembles 3:25 in common numbering.':
        'The reference to Baruch is uncertain. The wording resembles 3:25 in common numbering.',
    'Check especially Wisdom 11:33.': 'Wisdom 11:33 is particularly uncertain.',
    'Check the reference to Acts 17:13.': 'The reference to Acts 17:13 is tentative.',
    'Check against the edition, particularly book V.': 'Compare book V.',
    'Check especially Isaiah 13:16 and 16:4, Psalm 82:25, and Sirach 43:20.':
        'Isaiah 13:16 and 16:4, Psalm 82:25, and Sirach 43:20 are particularly uncertain.',
    'Check the date against the reference to Eugenius III and Reims below, which points to 1148.':
        'The reference to Eugenius III and Reims below points to 1148.',
    'Compare the scan before reading infinitae.': 'The alternative reading infinitae is uncertain.',
    'Check Matthew 4:1, Romans 7:26, and Colossians 3:14.': 'Matthew 4:1, Romans 7:26, and Colossians 3:14 are uncertain.',
    'Check these readings.': 'These readings are uncertain.',
    'Check the chapter number 47 in the reference to Calvin.': 'The chapter number 47 in the reference to Calvin is uncertain.',
    'Check the verse numbers.': 'The verse numbers are uncertain.',
    'Several references require checking': 'Several references are uncertain',
    'Other verse numbers also require checking.': 'Other verse numbers are also uncertain.',
    'Verify the intended reference against the body.': 'The intended reference is uncertain.',
    'Verify the intended reference.': 'The intended reference is uncertain.',
    'Verify the somewhat blurred final digit of the second reference.': 'The final digit of the second reference is blurred.',
    'Check the first and last digits against the scan.': 'The first and last digits are uncertain.',
    'Check the intended page.': 'The intended page is uncertain.',
    'Check “doceunt” against the impression and the citation in the text.': 'The reading “doceunt” is uncertain.',
    'Verify whether the psalm is LXXIII.': 'The reference may be to Psalm LXXIII.',
    'Verify the figure against the text.': 'The figure is tentative.',
    'Verify the epithet “Sionita” before identifying this author.': 'The epithet “Sionita” and the author’s identity are uncertain.',
    'Check the spelling of the surname against the cited passage.': 'The spelling of the surname is uncertain.',
    'Check the faint number after “magnitudine,” read here as 231.': 'The faint number after “magnitudine” is read here as 231.',
    'Check the spelling of Cæmerarius against the passage.': 'The spelling of Cæmerarius is tentative.',
    'Check the expansion of SS. against p. 643.': 'The expansion of SS. is tentative. Compare p. 643.',
    'Check its sense and a possible misprint for “ubiquitate” against p. 415.': 'It may be a misprint for “ubiquitate.” Compare p. 415.',
    'Check the mark over the final i of Deĩ.': 'The mark over the final i of Deĩ is uncertain.',
    'Check the Greek ligatures and the sense of “spiritu, genere Dei” against pp. 179 and 205.':
        'The Greek ligatures and the sense of “spiritu, genere Dei” are uncertain. Compare pp. 179 and 205.',
    'Check the spelling of Cypariossa against p. 286.': 'The spelling of Cypariossa is tentative. Compare p. 286.',
    'Check the wording and reference.': 'The wording and reference are uncertain.',
    'Check the printed “Ephiphan.” and “Tyrrhone” against the cited passages.': 'The printed “Ephiphan.” and “Tyrrhone” are uncertain.',
    'Check the reading “necessitate fide praescientiae.”': 'The reading “necessitate fide praescientiae” is uncertain.',
    'Check the reading and the proposed destination 576.': 'The intended destination may be 576.',
    'Check the intended number against the section on simplicity.': 'Compare the section on simplicity.',
    'Check “praesentia” against p. 552.': 'The reading “praesentia” is tentative. Compare p. 552.',
    'warrants checking in context.': 'is uncertain in context.',
    'Check the apparent misprint “praederminatione.”': 'The printed “praederminatione” appears to be a misprint.',
    'Check the printed reference 45 for “Jehovah.”': 'The printed reference 45 for “Jehovah” is uncertain.',
    'Check the order 533, 524, 530 and the reference 531.': 'The order 533, 524, 530 and the reference 531 are uncertain.',
    'Check the reference 104.': 'The reference 104 is uncertain.',
    'Check the Greek type against the quotation on p. 557.': 'The Greek type is uncertain. Compare the quotation on p. 557.',
    'Check the Greek accents.': 'The Greek accents are uncertain.',
    'Check the damaged final letters of “creatæ” and the accent in “notitià.”': 'The final letters of “creatæ” are damaged. The accent in “notitià” is uncertain.',
    'Check the faint middle digit in 420.': 'The middle digit in 420 is faint.',
    'Check the inked end of this catchword against the start of the next page.': 'The inked end of this catchword is uncertain. Compare the start of the next page.',
    'Check whether the sense requires “gloriæ.”': 'The sense may require “gloriæ.”',
    'Check the expansion of the final Greek ligature in πολυθεότητος.': 'The expansion of the final Greek ligature in πολυθεότητος is tentative.',
    'Check the case of Deo.': 'The case of Deo is uncertain.',
    'Check the printed reference 334.': 'The printed reference 334 is uncertain.',
    'Check whether printed p. 472 (leaf 491), where Luther is discussed in this connection, was intended.':
        'The intended reference may be to printed p. 472 (leaf 491), where Luther is discussed in this connection.',
    'Check the references to p. 245.': 'The references to p. 245 are uncertain.',
    'Check against the discussion of simplicity on p. 284.': 'Compare the discussion of simplicity on p. 284.',
    'Check the Greek ending of πολυθεΐᾳ.': 'The Greek ending of πολυθεΐᾳ is uncertain.',
    'Check the spacing of the line abbreviation after 48.': 'The spacing of the line abbreviation after 48 is uncertain.',
    'Check the final two letters.': 'The final two letters are uncertain.',
    'Check the Greek ending.': 'The Greek ending is uncertain.',
    'Check the compressed first Greek word against the quotation.': 'The first Greek word is compressed and uncertain.',
    'Verify the middle Hebrew letter against the scan.': 'The middle Hebrew letter is uncertain.',
    'Check whether Joh. X. 34 (John 10:34) is intended.': 'The intended reference may be Joh. X. 34 (John 10:34).',
    'Check the Greek ligatures and accent.': 'The Greek ligatures and accent are uncertain.',
    'Check the spelling of the Greek ending.': 'The spelling of the Greek ending is uncertain.',
    'Check the initial letters of “tu” at the left edge.': 'The initial letters of “tu” at the left edge are uncertain.',
    'Check the ending of Dominum.': 'The ending of Dominum is uncertain.',
    'Check the pointing and the ink mark across the page number.': 'The pointing is uncertain. An ink mark crosses the page number.',
    'warrant comparison with the print.': 'are tentative.',
    'before resolving the citation.': 'for a possible parallel.',
    'Check the chronology of the reference to Priscillianism in Spain.': 'The chronology of the reference to Priscillianism in Spain is uncertain.',
    'Check the chronology of the council of Constantinople.': 'The chronology of the council of Constantinople is uncertain here.',
    'Check the date of the Alexandrian synod.': 'The date given for the Alexandrian synod is uncertain.',
    'Check whether this combines Hebrews 10:5 and 7.': 'This may combine Hebrews 10:5 and 7.',
    'Check the Greek and the catchword in the image.': 'The Greek and the catchword are uncertain.',
    'and awaits verification.': 'and is tentative.',
    'The proposed identifications need review.': 'The identifications are tentative.',
    'Check the small Greek type, especially the last term.': 'The small Greek type is uncertain, especially the last term.',
    'Verify the Greek forms.': 'The Greek forms are tentative.',
    'Check the repeated numeral and the order of the last two page references.': 'The repeated numeral and the order of the last two page references are uncertain.',
    # Reusable uncertainty language
    'needs checking.': 'is uncertain.', 'needs verification.': 'is uncertain.',
    'requires checking.': 'is uncertain.', 'requires verification.': 'is tentative.',
    'need checking.': 'are uncertain.', 'require verification.': 'are tentative.',
    'Check against ἀγαπᾶν': 'Compare ἀγαπᾶν',
    'Check 1 Chronicles 18:20 against': 'Compare 1 Chronicles 18:20 with',
    'Check Deuteronomy 28:36 against': 'Compare Deuteronomy 28:36 with',
    'Check especially Romans 3:29 against': 'Compare Romans 3:29 with',
    'Check the angel’s prohibition at Revelation 19:10 against': 'Compare the angel’s prohibition at Revelation 19:10 with',
    'Check Matthew 25:24, Psalm 55:10 and Isaiah 40:13 against': 'Compare Matthew 25:24, Psalm 55:10 and Isaiah 40:13 with',
    # Glossary guidance becomes a note on usage.
    'Distinguish the discipline from the different senses of its name.': 'The word can denote the discipline or have other senses.',
    'Preserve the distinction between revelation and the knowledge drawn from it.': 'Revelation is distinct from the knowledge drawn from it.',
    'Use the appropriate object, as in knowledge of salvation.': 'Often qualified by its object, as in knowledge of salvation.',
    'Distinguish saving faith, a body of teaching and fidelity to a pledge.': 'May mean saving faith, a body of teaching or fidelity to a pledge.',
    'Keep the form Christ where it occurs in the text.': 'The text also uses the form Christ.',
    'Preserve the distinction between the altered and unaltered texts.': 'The altered and unaltered texts are distinct.',
    'Distinguish the view being attributed to Augustine from Calov’s judgment.': 'The view attributed to Augustine can differ from Calov’s own judgment.',
    'Keep the qualifications on particular, universal and other uses of grace.': 'The context distinguishes particular, universal and other uses of grace.',
    'Retain the historical theological category.': 'A historical theological category.',
    'Keep the title of the source distinct from references to individual passages.': 'Can name the source as a whole or refer to individual passages.',
}

_REPLACE = dict.fromkeys(_OMIT, '') | _WORDING
_PHRASE = re.compile('|'.join(map(re.escape, sorted(_REPLACE, key=len, reverse=True))))
_TASK = re.compile(r'\b(?:checks?|checking|checked|verify|verification|review(?:er|ed|ing)?|pending|'
                   r'pilot|approval|adjudicat\w*|awaiting|please|editorial task|before emending)\b', re.I)


@lru_cache(maxsize=8192)
def reader_note(text):
    """Keep scholarly uncertainty. Fail on unmatched task language in new notes."""
    result = _PHRASE.sub(lambda m: _REPLACE[m.group()], text)
    if _TASK.search(result):
        raise ValueError('Unresolved editorial wording in reader note: '+result)
    if result != text:
        result = re.sub(' +', ' ', result).strip()
    return result


def _keep(item, fields):
    # New review fields stay private until explicitly selected here.
    for key in item.keys() - set(fields.split()):
        del item[key]


def project(data):
    """Mutate a full Review 3 data set for reading, before reader fingerprinting."""
    w = data['work']
    _keep(data, 'work passages authorities annotationRun reviewedOnly')
    _keep(data['annotationRun'], 'id agent')
    _keep(w, 'slug title author year imprint volume volumeLabel volumeCount edition reader snapshot '
             'source shelfmark opening openingPassage pages display iiifManifest authorName language '
             'languageName provider institution imageCredit sourceNotice coverage exampleSearches translations '
             'english full chunkSize counts uncertain readingTerms volumeRoman relatedVolumes revision base '
             'englishSearches supplement offline correctionVersion includeTei')
    w.update(audience='reader', review3=True)
    w['coverage'] = reader_note(w['coverage'])
    if 'supplement' in w:
        _keep(w['supplement'], 'first last leaves blocks segments')
    for page in w['pages']:
        _keep(page, 'seq id surface width height printed printedRaw printStatus label chapter group part scan '
                    'href scanStatus toc filename blocks englishCount hasEnglish section aiTranscription '
                    'description expectedPrinted canvas providerLabel indexHeading suppliedCatchword')
        if page.get('description'):
            page['description'] = reader_note(page['description'])
    en = w['english']
    _keep(en, 'version agent date total accepted glossary translated')
    if 'glossary' in en:
        _keep(en['glossary'], 'version status terms')
    for term in w.get('readingTerms', []) + en.get('glossary', {}).get('terms', []):
        _keep(term, 'term english note id seq')
        term['note'] = reader_note(term['note'])
    for t in w['translations']:
        _keep(t, 'id ids seq text note agent date status')
        t['note'] = reader_note(t.get('note', ''))
    data['authorities'] = [a for a in data['authorities'] if not a.get('withheld')]
    _keep(w['counts'], 'mentions topics links lines discourse phrases passages authorities textPages activeAuthorities')
    w['counts']['authorities'] = w['counts']['activeAuthorities'] = len(data['authorities'])
    for a in data['authorities']:
        _keep(a, 'id kind label info terms topics review bible authorityKey crossVolume related aliases preferredLabel')
        a['info'] = reader_note(a['info'])
        for link in a.get('crossVolume', []):
            _keep(link, 'volume label target seq printed count authority href')
    for b in data['passages']:
        _keep(b, 'id volume seq text zone lines styles role target part mentions topics scope discourse originalText '
                 'sourceColumn links englishLinks lineEnd startOfWord joinedWord continuation preceding indexTerm '
                 'phrases readingNote printedScripture correction indexQuestion otherPages columnEnd columnStart')
        if b.get('readingNote'):
            b['readingNote'] = reader_note(b['readingNote'])
        for link in b.get('links', []):
            _keep(link, 'id kind quote start end target note review page question pageDiscrepancy line enStart enEnd '
                        'zone reading targetLine prefix')
            link['note'] = reader_note(link['note'])
        for link in b.get('englishLinks', []):
            _keep(link, 'id start end')
        for kind in ('mentions', 'topics', 'phrases', 'discourse'):
            for item in b.get(kind, []):
                _keep(item, 'id entity form kind start end review concept scheme book chapter first last prefix suffix '
                            'role evidence lemma')
    return data
