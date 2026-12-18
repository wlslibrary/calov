"""Volume I navigation. Preserve the witness labels independently of scan order."""
from bisect import bisect_right
import xml.etree.ElementTree as ET
from urllib.parse import quote
import json

NS = '{http://www.tei-c.org/ns/1.0}'
ID = '{http://www.w3.org/XML/1998/namespace}id'

# Keys are export sequences. Labels are concise editorial aids, not replacements
# for the transcribed headings. A new division sometimes begins mid-page.
DIVISIONS = {
    1: ('Front matter', 'Göttingen source notice', 'leaf'),
    2: ('Front matter', 'Opening leaves', 'front'),
    7: ('Front matter', 'Portrait of Calov', 'front'),
    8: ('Front matter', 'Illustrated title', 'front'),
    10: ('Front matter', 'Title page', 'front'),
    12: ('Front matter', 'Epistola dedicatoria', 'front'),
    39: ('Front matter', 'Praefatio ad lectorem', 'front'),
    47: ('Front matter', 'Carmina', 'front'),
    50: ('Caput I', 'De natura theologiae', 'body'),
    140: ('Caput II', 'De religione', 'body'),
    317: ('Caput III', 'De revelatione divina', 'body'),
    497: ('Caput IV', 'De Scriptura Sacra', 'body'),
    816: ('Caput V', 'De articulis fidei', 'body'),
    929: ('Supplement', 'Unnumbered leaf', 'leaf'),
    930: ('Supplement', 'Digressio de nova theologia', 'body'),
    950: ('Supplement', 'Consideratio novae theologiae', 'body'),
    1270: ('Back matter', 'Index I · Chapters and questions', 'index'),
    1293: ('Back matter', 'Index II · Scripture', 'index'),
    1296: ('Back matter', 'Index III · Authors', 'index'),
    1327: ('Back matter', 'Index IV · Subjects and words', 'index'),
    1340: ('Back matter', 'Errata', 'errata'),
    1341: ('Back matter', 'Closing leaves', 'leaf'),
}

# Section openings on the same leaf as their chapter have one outline link.
SECTIONS = {
    50: 'Theoremata didactica', 66: 'Quaestiones controversae',
    140: 'Theoremata didactica', 174: 'Quaestiones controversae',
    317: 'Theoremata didactica', 352: 'Quaestiones controversae',
    497: 'Theoremata didactica', 577: 'Quaestiones controversae',
    816: 'Theoremata didactica', 853: 'Quaestiones controversae',
    950: 'I · Adumbratio', 955: 'II · Examen hypothesium',
    1047: 'III · De syncretismo',
}
LANDMARKS = {
    77: 'Habitus theoreticus an practicus?',
    190: 'De religione Judaica',
    264: 'De Calvinianis',
    374: 'De traditione',
    407: 'De ratione humana',
    627: 'De autoritate Scripturae',
    658: 'De sufficientia Scripturae',
    679: 'De perspicuitate Scripturae',
    711: 'De interpretatione Scripturae',
    767: 'De integritate canonis',
    780: 'De puritate fontium',
    1019: 'De necessitate bonorum operum',
}

# Each pair records the exact anomalous label and the possible locator from
# surrounding pages. The latter is for lookup only. Never renumber a witness.
EXCEPTIONS = {
    385: ('36', '336'), 459: ('40', '410'), 461: ('42', '412'),
    470: ('46', '421'), 527: ('474', '478'), 528: ('475', '479'),
    1026: ('975', '973'),
}


def pages_for(raw: bytes, cfg: dict) -> list:
    """Build an ordered map, including the provider sheet and untranscribed leaves."""
    doc = ET.fromstring(raw)
    surfaces = doc.findall(f'{NS}facsimile/{NS}surface')
    markers = list(doc.find(NS+'text').iter(NS+'pb'))
    if len(markers) != len(surfaces) or len(markers) != 1346:
        raise ValueError('Reconcile the page and surface counts before rebuilding Volume I')
    labels = {}
    sections = set()
    chapters = set()
    for element in doc.find(NS+'text').iter():
        if element.tag == NS+'pb':
            seq = int(element.attrib['n'])
        elif element.tag == NS+'fw' and element.get('type') == 'page-number':
            if seq in labels:
                raise ValueError(f'Multiple printed labels on local image {seq}')
            labels[seq] = ' '.join(''.join(element.itertext()).split())
        elif element.tag == NS+'ab':
            if element.get('type') == 'chapter-heading':
                chapters.add(seq)
            elif element.get('type') == 'section-heading':
                sections.add(seq)
    if sections != set(SECTIONS) or chapters != {50,140,317,497,816,950,1270,1293,1296,1327,1340}:
        raise ValueError('Reconcile the outline against the new source headings')
    anchors = {page['seq']: page for page in cfg['pages']}
    starts = sorted(DIVISIONS)
    result = []
    for seq, (surface, pb) in enumerate(zip(surfaces, markers), 1):
        if (surface.get(ID) != f'facs_{seq}' or pb.get('n') != str(seq)
                or pb.get('facs') != '#'+surface.get(ID)):
            raise ValueError(f'Unmatched surface or page order at sequence {seq}')
        division = starts[bisect_right(starts,seq)-1]
        group, chapter, part = DIVISIONS[division]
        if division == seq:
            section = None
        if seq in SECTIONS:
            section = SECTIONS[seq]
        label = (chapter if seq == division else
                 LANDMARKS.get(seq, SECTIONS.get(seq, chapter)))
        if seq in (9,11):
            label = chapter = 'Untranscribed leaf'
        printed_raw = labels.get(seq)
        printed = printed_raw.removesuffix('.') if printed_raw else None
        # The provider sheet precedes the first GDZ image. Only the pilot
        # canvases have been checked. Never turn this offset into a canvas ID.
        anchor = anchors.get(seq, {})
        verified = bool(anchor.get('canvas'))
        scan = anchor['scan'] if verified else (seq-1 if seq > 1 else None)
        href = cfg['source']
        if scan:
            href += '?tify='+quote(json.dumps({'pages':[scan]},separators=(',',':')))
        page = dict(seq=seq, id=f'cal-v1-pb{seq:04d}', surface=f'cal-v1-s{seq:04d}',
                    width=int(surface.attrib['lrx']), height=int(surface.attrib['lry']),
                    printed=printed, printedRaw=printed_raw,
                    printStatus='transcribed' if printed else 'unmarked',
                    label=label, chapter=chapter, group=group, part=part,
                    scan=scan, href=href,
                    scanStatus='verified' if verified else 'inferred' if scan else 'notice',
                    toc=seq not in (1,2,1341) and (seq in DIVISIONS or seq in SECTIONS or seq in LANDMARKS))
        if section:
            page['section'] = section
        if seq in EXCEPTIONS:
            original, expected = EXCEPTIONS[seq]
            if printed != original:
                raise ValueError(f'Revisit the printed page anomaly on image {seq}')
            page.update(printStatus='anomaly', expectedPrinted=expected)
        if seq == 1:
            page['description'] = 'The export opens with a modern source and conditions sheet outside the historical volume.'
        elif surface.find('.//'+NS+'zone[@rendition="Line"]') is None:
            page['description'] = 'No text lines are recorded for this image. Its contents await visual review.'
        if verified:
            if anchor.get('printed') != printed:
                raise ValueError(f'Reconcile pilot pagination at {seq}')
            for key in ('canvas','providerLabel','description','label','chapter','indexHeading'):
                if key in anchor:
                    page[key] = anchor[key]
        result.append(page)
    return result
