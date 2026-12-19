"""Volume II. Project the pinned Transkribus text, region order and scan map."""
from bisect import bisect_right
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path
from urllib.parse import quote, unquote
import xml.etree.ElementTree as ET

import build
from latin_volume import (ID, LANG, T, attach_margins, continuous_styles, join_regions,
                          require, tag, transform, zone_map)

VOLUME = build.PROJECT / 'v02'
PREFIX = 'cal-v2-'
DIVISIONS = {
    1: ('Front matter', 'Göttingen source notice', 'leaf'),
    2: ('Front matter', 'Opening leaves', 'leaf'),
    6: ('Front matter', 'Title page', 'front'),
    7: ('Front matter', 'Library stamp', 'leaf'),
    8: ('Front matter', 'Epistola dedicatoria', 'front'),
    18: ('Front matter', 'Praefatio ad lectorem', 'front'),
    22: ('Ingressus', 'De partitione theologiae', 'body'),
    46: ('Caput I', 'De notitia Dei naturali', 'body'),
    128: ('Caput II', 'De existentia et nominibus Dei', 'body'),
    197: ('Caput III', 'De descriptione Dei', 'body'),
    242: ('Caput IV', 'De attributis divinis in genere', 'body'),
    296: ('Caput V', 'De unitate et simplicitate Dei', 'body'),
    329: ('Caput VI', 'De veritate et immutabilitate Dei', 'body'),
    350: ('Caput VII', 'De bonitate et sanctitate Dei', 'body'),
    398: ('Caput IIX', 'De immensitate et aeternitate Dei', 'body'),
    452: ('Caput IX', 'De immortalitate, vita, intellectu, voluntate ac libertate Dei', 'body'),
    505: ('Caput X', 'De omnipotentia et omniscientia Dei', 'body'),
    575: ('Caput XI', 'De gratia, justitia et veracitate divina', 'body'),
    631: ('Caput XII', 'De omnipraesentia Dei', 'body'),
    670: ('Coronis', 'Coronis doctrinae de attributis Dei', 'body'),
    674: ('Back matter', 'Index I · Chapters, subjects and questions', 'index'),
    684: ('Back matter', 'Index II · Scripture', 'index'),
    688: ('Back matter', 'Index III · Authors', 'index'),
    706: ('Back matter', 'Index IV · Words and things', 'index'),
    720: ('Back matter', 'Errata', 'errata'),
    721: ('Back matter', 'Closing leaves', 'leaf')
}
SECTIONS = {
    46: 'Theoremata didactica', 82: 'Quaestiones controversae',
    128: 'Theoremata didactica', 160: 'Quaestiones controversae',
    212: 'Quaestiones controversae', 256: 'Quaestiones controversae',
    311: 'Quaestiones controversae', 340: 'Quaestiones controversae'
}
LANDMARKS = {
    37: 'Finis theologiae', 48: 'Notitia insita et acquisita',
    124: 'Num notitia naturalis ad salutem sufficiat?', 135: 'De nominibus Dei',
    175: 'De nomine Jehovah', 234: 'De infinitate Dei', 248: 'Majestas Dei',
    250: 'Beatitudo Dei', 303: 'Simplicitas Dei', 363: 'Utrum Deus causa peccati sit?',
    403: 'Aeternitas Dei', 414: 'De immensitate Dei', 456: 'Intellectus Dei',
    458: 'Voluntas Dei', 474: 'Libertas Dei', 513: 'Omniscientia Dei',
    530: 'De futuris contingentibus', 535: 'An detur scientia media in Deo?',
    584: 'Justitia Dei', 589: 'Veracitas Dei', 641: 'De praesentia Dei'
}
UNTRANSCRIBED = {
    1: 'Göttingen source and conditions sheet', 2: 'Front cover',
    3: 'Armorial bookplate', 4: 'Library barcode', 5: 'Flyleaf',
    7: 'Library stamp', 724: 'Endpaper with handwriting',
    725: 'Binding', 726: 'Color target'
}
# Export readings are retained. These alternate locators follow the adjacent sequence.
EXCEPTIONS = {131:110, 388:369, 404:385, 408:389, 435:416, 440:421,
              491:472, 534:515, 577:558, 651:632, 670:651, 674:655}


def page_map(doc, cfg, rows):
    surfaces = doc.findall(f'{T}facsimile/{T}surface')
    starts = sorted(DIVISIONS)
    pages = []
    for n, (surf, pb) in enumerate(zip(surfaces, doc.find(T+'text').iter(T+'pb'), strict=True), 1):
        require(pb.get('n') == str(n) and pb.get('facs') == f'#facs_{n}', 'Check page order')
        name = unquote(surf.find(T+'graphic').get('url'))
        require(Path(name).name == name and name.startswith(f'{n:04}_') and name.endswith('.jpg'),
                f'Unexpected image name on leaf {n}')
        div = starts[bisect_right(starts,n)-1]
        group, chapter, part = DIVISIONS[div]
        if n == div:
            section = None
        if n in SECTIONS:
            section = SECTIONS[n]
        label = chapter if n == div else LANDMARKS.get(n, SECTIONS.get(n, chapter))
        labels = [' '.join(''.join(e.itertext()).split()) for e in rows[n] if e.get('type') == 'page-number']
        if n == 158:
            require(labels == ['Dei.', '137'], 'Review the running title at leaf 158')
            labels = labels[1:]
        require(len(labels) <= 1, f'Multiple labels on leaf {n}')
        raw_label = labels[0] if labels else None
        printed = raw_label.removeprefix('p.').removesuffix('.') if raw_label else None
        scan = n-1 if n>1 else None
        href = cfg['source']
        if scan:
            href += '?tify='+quote(build.dumps({'pages':[scan]}))
        page = dict(seq=n, filename=name, blocks=[], printed=printed, printedRaw=raw_label,
                    printStatus='transcribed' if printed else 'unmarked',
                    label=label, chapter=chapter, group=group, part=part,
                    scan=scan, href=href, scanStatus='inferred' if scan else 'notice',
                    toc=n not in (1,2,7,721) and (n in DIVISIONS or n in SECTIONS or n in LANDMARKS))
        if section:
            page['section'] = section
        if n in EXCEPTIONS:
            page.update(printStatus='anomaly', expectedPrinted=str(EXCEPTIONS[n]))
        if not rows[n]:
            page['label'] = UNTRANSCRIBED.get(n,chapter)
            page['description'] = page['label'] + '. This image has no transcription in the export.'
        pages.append(page)
    require(len(pages) == 726, 'Expected 726 surfaces')
    return pages


def header(cfg, digest, comments):
    node = ET.parse(VOLUME/'header.xml').getroot()
    for kind, value in [('git', cfg['sourceCommit']), ('sha256', digest)]:
        node.find(f'.//{T}idno[@type="{kind}"]').text = value
    notes = node.find('.//'+T+'notesStmt')
    for key, note in comments.items():
        ET.SubElement(notes, T+'note', type='transcriber', target='#'+key).text = note
    ET.indent(node, space='  ', level=1)
    return node


def make_latin():
    ET.register_namespace('', T[1:-1])
    cfg = json.loads(build.read(VOLUME/'work.json'))
    raw = (build.ROOT/cfg['directory']).with_suffix('.xml').read_bytes()
    digest = sha256(raw).hexdigest()
    require(digest == json.loads(build.read(VOLUME/'intake.json'))['tei_sha256'],
            'Reconcile Volume II with the pinned TEI before rebuilding')
    doc = ET.fromstring(raw)
    rows = defaultdict(list)
    for el in doc.find(T+'text').iter():
        if tag(el) == 'pb':
            n = int(el.get('n'))
        elif el.get('facs') and tag(el) != 'lb':
            require(el.get('facs').startswith(f'#facs_{n}_'), 'Wrong region order')
            rows[n].append(el)
    pages = page_map(doc,cfg,rows)
    facs, boxes = zone_map(doc,pages,prefix=PREFIX)
    records, comments, blocks, markers = [], {}, {}, {}
    text = ET.Element(T+'text',{LANG:'la'})
    groups = {name:ET.SubElement(text,T+name) for name in ('front','body','back')}
    qa = dict(sourceSHA256=digest, untranscribed=[], inferredNoteTargets=0)
    for page in pages:
        n = page['seq']
        if n in DIVISIONS:
            area = 'front' if n<22 else 'back' if n>=674 else 'body'
            div = ET.SubElement(groups[area],T+'div',{ID:PREFIX+f'group-{n:04}',
                                'type':page['part'],'n':page['group']})
        pb = ET.SubElement(div,T+'pb',{ID:page['id'],'facs':'#'+page['surface']})
        if page['printed']:
            pb.set('n',page['printed'])
        markers[n] = pb
        if not rows[n]:
            qa['untranscribed'].append(n)
            ET.SubElement(div,T+'gap',reason='notTranscribed',extent='1',unit='page')
        local = []
        for i, block in enumerate(rows[n],1):
            # Resolve untyped regions and a misclassified running title, preserving the words.
            if block.get('type') == '' and n in (93,126):
                block.set('type','level-1-topic-heading')
            if (block.get('type') == '' and n in (210,222)) or (n == 158 and i == 1):
                block.tag = T+'fw'
                block.set('type','header')
            transform(block,page,PREFIX+f'x{n:04}-{i:02}',comments)
            entry = build.text_record(block,page,boxes,cfg)
            div.append(block)
            block.tail = '\n'
            blocks[entry['zone']] = block
            local.append(entry)
        qa['inferredNoteTargets'] += attach_margins(local,boxes,blocks)
        records.extend(local)
    join_regions(records,blocks,markers,qa)
    qa['styleJoins'] = continuous_styles(records)
    lines = [line[1] for record in records for line in record['lines']]
    require(len(lines)==len(set(lines))==24927, 'Missing or duplicate lines')
    require(len(blocks)==len(records)==4135 and set(boxes)==set(lines)|set(blocks), 'Check zone coverage')
    require(qa['untranscribed']==[1,2,3,4,5,7,*range(678,727)],'Check untranscribed leaves')
    qa.update(surfaces=len(pages), regions=len(records), lines=len(lines), emptyRegions=[],
              transcriberComments=len(comments),
              retainedDivisionMarks=sum(b['text'].count('¬') for b in records if b['role']!='fw'))
    root = ET.Element(T+'TEI',{ID:'cal-v2', LANG:'en'})
    root.extend([header(cfg,digest,comments),facs,text])
    keys = [el.get(ID) for el in root.iter() if el.get(ID)]
    keyset = set(keys)
    require(len(keys)==len(keyset), 'Duplicate TEI identifiers')
    for el in root.iter():
        for attr in ('facs','who','target'):
            for ref in el.get(attr,'').split():
                require(ref.startswith('#') and ref[1:] in keyset, 'Unresolved reference '+ref)
    xml = ET.tostring(root,encoding='utf-8',xml_declaration=True)
    require(b'files.transkribus.eu' not in xml, 'Source service URL in TEI')
    return pages,xml,records,qa,cfg
