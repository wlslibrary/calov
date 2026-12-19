"""Volume III. Project the pinned Transkribus text, region order and scan map."""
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

VOLUME = build.PROJECT / 'v03'
PREFIX = 'cal-v3-'
DIVISIONS = {
    1: ('Front matter', 'Göttingen source notice', 'leaf'),
    2: ('Front matter', 'Opening leaves', 'leaf'),
    6: ('Front matter', 'Title page', 'front'),
    7: ('Front matter', 'Library stamp', 'leaf'),
    8: ('Front matter', 'Epistola dedicatoria', 'front'),
    38: ('Front matter', 'Praefatio ad lectorem', 'front'),
    40: ('I · De SS. Trinitate', 'Prooemium', 'body'),
    46: ('I · De SS. Trinitate', 'I. De pluralitate personarum divinarum', 'body'),
    100: ('I · De SS. Trinitate', 'II. De sacrosancta Trinitate', 'body'),
    192: ('II · De Deo Patre', 'I. Descriptio, aeterna subsistentia et deitas', 'body'),
    230: ('II · De Deo Patre', 'II. De charactere personali Patris', 'body'),
    274: ('III · De Filio Dei', 'I. Descriptio et aeterna praeexistentia', 'body'),
    391: ('III · De Filio Dei', 'II. De deitate Filii Dei', 'body'),
    574: ('III · De Filio Dei', 'III. De charactere hypostatico et generatione', 'body'),
    734: ('IV · De Spiritu Sancto', 'I. Descriptio et hypostasis', 'body'),
    797: ('IV · De Spiritu Sancto', 'II. De deitate Spiritus Sancti', 'body'),
    842: ('IV · De Spiritu Sancto', 'III. De charactere personali et processione', 'body'),
    921: ('V · De creatione', 'I. De descriptione creationis', 'body'),
    966: ('V · De creatione', 'II. De operibus hexæmeri', 'body'),
    1166: ('VI · De providentia', 'I. De providentia Dei in genere', 'body'),
    1228: ('VI · De providentia', 'II. De conservatione et gubernatione', 'body'),
    1255: ('VII · De fruitione Dei', 'De fine hominis ultimo', 'body'),
    1276: ('Back matter', 'Index · Articles, chapters and questions', 'index'),
    1290: ('Back matter', 'Closing leaves', 'leaf')
}
SECTIONS = {}
LANDMARKS = {1275:'Oratio'}
UNTRANSCRIBED = {
    1:'Göttingen source and conditions sheet', 2:'Front cover', 3:'Bookplate',
    4:'Library barcode', 5:'Flyleaf', 7:'Library stamp',
    1292:'Endpaper with handwriting', 1293:'Binding', 1294:'Color target'
}
EXCEPTIONS = {30:25, 180:141, 623:584, 734:695, 859:820, 1092:1053, 1152:1113, 1164:1125}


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
        require(len(labels) <= 1, f'Multiple labels on leaf {n}')
        raw_label = labels[0] if labels else None
        printed = raw_label.removeprefix('p.').strip('(). ') if raw_label else None
        scan = n-1 if n>1 else None
        href = cfg['source']
        if scan:
            href += '?tify='+quote(build.dumps({'pages':[scan]}))
        page = dict(seq=n, filename=name, blocks=[], printed=printed, printedRaw=raw_label,
                    printStatus='transcribed' if printed else 'unmarked',
                    label=label, chapter=chapter, group=group, part=part,
                    scan=scan, href=href, scanStatus='inferred' if scan else 'notice',
                    toc=n not in (1,2,7,1290) and (n in DIVISIONS or n in SECTIONS or n in LANDMARKS))
        if section:
            page['section'] = section
        if n in EXCEPTIONS:
            page.update(printStatus='anomaly', expectedPrinted=str(EXCEPTIONS[n]))
        if not rows[n]:
            page['label'] = UNTRANSCRIBED.get(n,chapter)
            page['description'] = page['label'] + '. This image has no transcription in the export.'
        pages.append(page)
    require(len(pages) == 1294, 'Expected 1294 surfaces')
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
            'Reconcile Volume III with the pinned TEI before rebuilding')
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
            area = 'front' if n<40 else 'back' if n>=1276 else 'body'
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
            supplied = n == 978 and i == 4
            if supplied:
                require(block.get('type')=='catch' and len(block)==1 and
                        not ''.join(block.itertext()).strip(), 'Recheck empty catchword')
                ET.SubElement(block,T+'supplied',reason='omitted',resp='#ai-scans',cert='low').text='in'
            transform(block,page,PREFIX+f'x{n:04}-{i:02}',comments)
            entry = build.text_record(block,page,boxes,cfg)
            if supplied:
                entry.update(verification='pending', transcription='calov-v03-supplement-001')
                page['suppliedCatchword'] = True
            div.append(block)
            block.tail = '\n'
            blocks[entry['zone']] = block
            local.append(entry)
        qa['inferredNoteTargets'] += attach_margins(local,boxes,blocks)
        records.extend(local)
    join_regions(records,blocks,markers,qa)
    qa['styleJoins'] = continuous_styles(records)
    lines = [line[1] for record in records for line in record['lines']]
    require(len(lines)==len(set(lines))==49565, 'Missing or duplicate lines')
    require(len(blocks)==len(records)==7856 and set(boxes)==set(lines)|set(blocks), 'Check zone coverage')
    require(qa['untranscribed']==[1,2,3,4,5,7,*range(1276,1295)],'Check untranscribed leaves')
    qa.update(surfaces=len(pages), regions=len(records), lines=len(lines), emptyRegions=['cal-v3-x0978-04'],
              transcriberComments=len(comments),
              retainedDivisionMarks=sum(b['text'].count('¬') for b in records if b['role']!='fw'))
    root = ET.Element(T+'TEI',{ID:'cal-v3', LANG:'en'})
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
