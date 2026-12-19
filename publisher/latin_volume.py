"""Project the pinned Transkribus export into TEI and a single continuous reading.

The ten editorial sample leaves supply the anchor vocabulary for the first
edition. Read the same TEI for the print view and the search stream. Preserve
the export, including its original line boundaries, outside this projection.
"""
from collections import Counter, defaultdict
from copy import deepcopy
import hashlib
from pathlib import Path
import re
import unicodedata
import xml.etree.ElementTree as ET

if __package__:
    from . import build
else:
    import build

T, ID, LANG = build.NS, build.ID, build.XML + 'lang'
LANG_TAGS = {'hebrew':'he', 'german':'de', 'greek':'grc'}
MASTER = Path(__file__).resolve().parents[1]/'editions/calov-systema/v01/source.xml'
PREFIX = 'cal-v1-'
tag = build.tag


def require(valid, reason):
    if not valid:
        raise ValueError(reason)


def slots(node):
    """Yield text and tail slots in document order, with line boundaries."""
    if node.tag == T+'lb':
        yield node, 'lb'
    if node.text:
        yield node, 'text'
    for child in node:
        yield from slots(child)
        if child.tail:
            yield child, 'tail'


def transform(block, page, uid, comments):
    """Translate custom labels without changing the enclosed reading."""
    role = tag(block)
    kind = block.get('type')
    block.set(ID, uid)
    if role == 'head':
        block.tag = T+'ab'
        block.set('type', 'caption')
    if page['part'] == 'index' and (role == 'p' or kind in ('paragraph-continued','new-paragraph')):
        block.tag = T+'ab'
        block.set('type','index-column')
        if kind:
            block.set('subtype',kind)
    block.text = block.tail = None
    for z in block.iter():
        if z is block:
            continue
        name = tag(z)
        for k in ('text','tail'):
            value = getattr(z,k)
            if value and '\n' in value:
                setattr(z,k,value.rstrip(' \t\n') or None)
        continued = z.attrib.pop('continued',None)
        if name == 'hi':
            require(z.attrib.pop('style')=='font-style: italic;', 'Unmapped emphasis')
            z.set('rend','italic')
        elif name in LANG_TAGS:
            z.tag = T+'foreign'
            z.set(LANG,LANG_TAGS[name])
        elif name == 'comment':
            # Do not turn an editor's suggestion into Calov's text.
            note = z.attrib.pop('type','')
            note = re.sub(r'\\u([0-9a-fA-F]{4})',lambda m:chr(int(m[1],16)),note)
            key = uid+'-c'+str(len(comments)+1)
            z.tag = T+'seg'
            z.set('type','commented')
            z.set(ID,key)
            comments[key] = note or 'Continuation of a transcriber comment in the source.'
        elif name == 'index-section-heading':
            z.tag = T+'seg'
            z.set('type','index-letter')
        elif 'index-entry' in name:
            z.tag = T+'seg'
            z.set('type','index-entry')
            level = re.search(r'\d+',name)
            if level:
                z.set('n',level[0])
            else:
                continued = 'true'
        else:
            require(name in ('lb','choice','abbr','expan','supplied'),'Unmapped tag '+name)
        if continued == 'true':
            z.set('rend','continued')
    previous = None
    for el,field in slots(block):
        if field != 'lb':
            previous = (el,field)
        elif previous:
            prior,k = previous
            s = getattr(prior,k)
            if s.endswith('¬'):
                setattr(prior,k,s[:-1])
                el.set('break','no')
            else:
                setattr(prior,k,s+' ')
            previous = None


def zone_map(doc, pages, prefix=PREFIX):
    boxes = {}
    ids = set()
    facs = doc.find(T+'facsimile')
    for surface,page in zip(facs.findall(T+'surface'),pages,strict=True):
        n = page['seq']
        require(surface.get(ID) == 'facs_'+str(n),'Wrong surface '+str(n))
        page.update(id=prefix+f'pb{n:04}',surface=prefix+f's{n:04}',
                    width=int(surface.get('lrx')),height=int(surface.get('lry')))
        surface.set(ID,page['surface'])
        surface.set('n',str(n))
        for graph in surface.findall(T+'graphic'):
            surface.remove(graph)
        for z in surface.iter(T+'zone'):
            key = z.get(ID)
            require(key not in ids,'Duplicate zone '+key)
            ids.add(key)
            kind = {'Line':'line','TextRegion':'region'}[z.attrib.pop('rendition')]
            z.attrib.pop('subtype',None)
            z.set('type',kind)
            xs,ys = zip(*(map(int,p.split(',')) for p in z.get('points').split()))
            boxes[key] = [min(xs),min(ys),max(xs),max(ys)]
    return facs,boxes


def attach_margins(rows,boxes,blocks):
    """An inferred layout target is provisional. Keep the original note order."""
    main = [b for b in rows if b['role'] not in ('note','fw')]
    count = 0
    for b in rows:
        if b['role']!='note' or b['target']:
            continue
        y = boxes[b['zone']][1]
        def score(a):
            _,top,_,bottom = boxes[a['zone']]
            return (max(top-y, y-bottom, 0),abs(top-y))
        anchor = min(main,key=score)
        b['target'] = anchor['id']
        note = blocks[b['zone']]
        note.set('target','#'+anchor['id'])
        note.set('cert','low')
        count += 1
    return count


def fold(s):
    return ''.join(k for k in unicodedata.normalize('NFD',s.lower()) if k.isalpha())


def stitch(left,right,blocks,markers,same_page=False):
    """Keep one occurrence, retaining both readable fragments for Lines mode."""
    a,b = left['text'],right['text']
    suffix,space,rest = b.partition(' ')
    require(space and rest and a.endswith('¬'),'Invalid word split '+left['id'])
    head = a[:-1]
    left['originalText'] = left.get('originalText',a).removesuffix('¬')
    right['originalText'] = b
    left.update(text=head+suffix,lineEnd=len(head))
    right.update(text=rest,startOfWord=suffix,joinedWord=(head.split()[-1]+suffix).rstrip('.,:;!?'))
    if same_page:
        left['columnEnd'] = right['columnStart'] = True
    else:
        left['continuation'] = [right['seq'],suffix,right['lines'][0][2]]
        right['preceding'] = left['seq']
        markers[right['seq']].set('break','no')
    # Styles are projected in the continuous coordinate system.
    shift = len(suffix)+1
    left['styles'] = [[x,min(y,len(head)),*flags] for x,y,*flags in left['styles'] if x<len(head)]
    left['styles'] += [[x+len(head),min(y,len(suffix))+len(head),*flags]
                       for x,y,*flags in right['styles'] if x<len(suffix)]
    right['styles'] = [[max(0,x-shift),y-shift,*flags] for x,y,*flags in right['styles'] if y>shift]
    for line in right['lines']:
        line[0] = max(0,line[0]-shift)
    right['lines'][0][3] = True
    first = blocks[left['zone']]
    second = blocks[right['zone']]
    element,k = list(slots(first))[-1]
    require(k!='lb' and getattr(element,k).endswith('¬'),'Missing division sign')
    setattr(element,k,getattr(element,k)[:-1])
    next(second.iter(T+'lb')).set('break','no')


def join_regions(rows,blocks,markers,qa):
    main = [b for b in rows if b['role'] not in ('fw','note')]
    catches = {b['seq']:b['text'] for b in rows if b['role']=='fw' and blocks[b['zone']].get('type')=='catch'}
    counts = Counter()
    uncertain = []
    for a,b in zip(main,main[1:]):
        seq = a['seq']
        if a.get('continuation'):  # Pre-existing editorial join in the pilot.
            require(a['continuation'][0]==b['seq'] and b['preceding']==seq,'Changed pilot break')
            markers[b['seq']].set('break','no')
            a['lineEnd'] = len(a['originalText'])
            b['joinedWord'] = a['text'].split()[-1]
            counts['page'] += 1
            continue
        if not a['text'].endswith('¬'):
            continue
        same = seq == b['seq']
        suffix,space,rest = b['text'].partition(' ')
        reason = None
        if seq == 156 and a.get('volume', 1) == 1 and not same:
            # Two incomplete paragraphs precede this catchword in export order.
            reason = 'Competing fragments on the preceding page'
        elif not space or not rest or not suffix[0].isalpha() or '¬' in suffix:
            reason = 'Uncertain continuation'
        elif same and not (a['role']==b['role']=='index-column' and suffix[0].islower()):
            reason = 'Separate blocks'
        elif not same:
            catch = fold(catches.get(seq,'').split(' ')[0])
            following = fold(suffix)
            if b['seq'] != seq+1 or not catch or not following or not (
                    following.startswith(catch) or catch.startswith(following)):
                reason = 'Catchword and following reading differ'
        if reason:
            uncertain.append(dict(source=a['id'],next=b['id'],reason=reason,seq=seq,
                                  end=a['text'][-32:],start=b['text'][:32],catch=catches.get(seq)))
            continue
        stitch(a,b,blocks,markers,same)
        counts['column' if same else 'page'] += 1
    qa.update(pageJoins=counts['page'],columnJoins=counts['column'],unresolvedJoins=uncertain)


def continuous_styles(rows):
    """Avoid introducing a DOM boundary in a word at a print-line style change.

    Preserve the TEI unchanged. In the reader use the style covering the larger
    fragment, and retain the language of a marked Greek or Hebrew fragment.
    """
    adjusted = []
    for b in rows:
        styles = b['styles']
        cuts = [l[0] for l in b['lines'] if l[0] and l[3]]
        if 'lineEnd' in b:
            cuts.append(b['lineEnd'])
        if not styles or not cuts:
            continue
        text = b['text']
        def flags(i):
            return next((s[2:] for s in styles if s[0]<=i<s[1]),[])
        for pos in cuts:
            before,after = flags(pos-1),flags(pos)
            if before == after:
                continue
            start = end = pos
            while start and text[start-1].isalpha():
                start -= 1
            while end<len(text) and text[end].isalpha():
                end += 1
            if start==pos or end==pos:
                continue
            keep = list(before if pos-start >= end-pos else after)
            for flag in before+after:
                if flag.startswith('lang:') and flag not in keep:
                    keep.append(flag)
            revised = []
            for a,z,*style in styles:
                if a<start:
                    revised.append([a,min(z,start),*style])
                if z>end:
                    revised.append([max(a,end),z,*style])
            if keep:
                revised.append([start,end,*keep])
            styles[:] = sorted(revised)
            adjusted.append([b['id'],pos])
    return adjusted


def header(editorial,comments):
    node = editorial.find(T+'teiHeader')
    node.find(f'.//{T}title[@type="sub"]').text = 'Volume I. Transcription for editorial review'
    revision = node.find('.//'+T+'edition')
    revision.set('n','0.2.0')
    revision.text = 'Volume I, full export with provisional markup'
    node.find(f'.//{T}respStmt[@{ID}="encoding"]/{T}resp').text = 'AI-assisted encoding and programmatic conversion'
    notes = node.find('.//'+T+'notesStmt')
    for key,note in comments.items():
        ET.SubElement(notes,T+'note',type='transcriber',target='#'+key).text = note
    encoding = node.find(T+'encodingDesc')
    encoding.clear()
    ET.SubElement(ET.SubElement(encoding,T+'samplingDecl'),T+'p').text = (
        'This edition includes every transcribed region in the export. A surface without '
        'transcribed lines is recorded separately. Absence of transcription does not establish a blank page.')
    policies = ET.SubElement(encoding,T+'editorialDecl')
    for p in (
        'The source transcription was prepared by people with Transkribus assistance. '
        'Automated conversion retains the original witness and typographic evidence for review. '
        'The source file remains authoritative for unresolved readings and editorial comments.',
        'Surface numbers record export order. Page numbers derive from transcribed page furniture. '
        'Passage order follows the source, including separate marginalia and running matter. '
        'An inferred note target is a provisional association based on vertical position.',
        'Prefer abbr within choice. An lb marked break="no" generally replaces a division sign. '
        'A continuation across pages is associated with the first page in continuous reading. '
        'Unresolved word division signs remain visible. The ten pilot leaves retain their editorial markup. '
        'Selected name, Scripture and index identifications are provisional.',
        'A segment marked commented points via the header notes to a transcriber observation. '
        'Some concern text supplied from another witness. Their readings and sources await review.'):
        ET.SubElement(policies,T+'p').text = p
    changes = node.find(T+'revisionDesc')
    change = ET.Element(T+'change',when='2026-12-18',who='#encoding')
    change.text = 'Extended coverage to the complete Volume I export, retaining sample passage identifiers.'
    changes.insert(0,change)
    ET.indent(node,space='  ',level=1)
    return node


def convert(raw: bytes, pilot: dict, pages: list) -> tuple[bytes,list,dict]:
    """Return the provisional TEI master, linked passages, and reporting data."""
    ET.register_namespace('',T[1:-1])
    curated = ET.parse(MASTER).getroot()
    digest = hashlib.sha256(raw).hexdigest()
    require(digest == curated.findtext(f'.//{T}idno[@type="sha256"]'),
            'Unrecognized export. Reconcile source changes and pilot annotations first.')
    require([p['seq'] for p in pages] == list(range(1,1347)),'Expected all ordered surfaces')
    source = ET.fromstring(raw)
    facs,boxes = zone_map(source,pages)
    sample = {e.get('facs')[1:]:e for e in curated.find(T+'text').iter()
              if e.get('facs') and tag(e) not in ('pb','lb')}
    prior = {b['zone']:b for b in pilot['passages']}
    require(sample.keys()==prior.keys(),'Pilot source and reading data disagree')
    raw_rows = defaultdict(list)
    for el in source.find(T+'text').iter():
        if tag(el)=='pb':
            seq = int(el.get('n'))
        elif el.get('facs') and tag(el)!='lb':
            require(el.get('facs').startswith(f'#facs_{seq}_'),'Wrong region order')
            raw_rows[seq].append(el)
    work = pilot['work']
    root = ET.Element(T+'TEI',{ID:'cal-v1',LANG:'en'})
    text = ET.Element(T+'text',{LANG:'la'})
    groups = {part:ET.SubElement(text,T+part) for part in ('front','body','back')}
    result,comments,blocks,markers = [],{},{},{}
    qa = dict(sourceSHA256=digest,untranscribed=[],inferredNoteTargets=0)
    group = paragraph = None
    for page in pages:
        n = page['seq']
        area = 'front' if n<50 else 'back' if n>=1270 else 'body'
        group_key = (area,page.get('group'),page['part'])
        if group != group_key:
            group = group_key
            part = ET.SubElement(groups[area],T+'div',{ID:PREFIX+f'group-{n:04}',
                                                       'type':page['part']})
            if page.get('group'):
                part.set('n',page['group'])
        pb = ET.SubElement(paragraph if paragraph is not None else part,T+'pb',
                           {ID:page['id'],'facs':'#'+page['surface']})
        markers[n] = pb
        if page.get('printed'):
            pb.set('n',str(page['printed']))
        if not raw_rows[n]:
            qa['untranscribed'].append(n)
            if n==929:
                ET.SubElement(part,T+'space',extent='1',unit='page')
            else:
                ET.SubElement(part,T+'gap',reason='notTranscribed',extent='1',unit='page')
        rows = []
        for index,block in enumerate(raw_rows[n],1):
            zone = block.get('facs')[1:]
            if zone in sample:
                block = sample[zone]
                record = deepcopy(prior[zone])
                require(record['id']==block.get(ID) and record['seq']==n,'Changed pilot ID '+zone)
            else:
                transform(block,page,PREFIX+f'x{n:04}-{index:02}',comments)
                record = build.text_record(block,page,boxes,work)
            if tag(block)=='head':
                block.tag = T+'ab'
            # Keep the two pilot paragraphs with their original child fragments.
            if record['id'] in ('cal-v1-b000015','cal-v1-b000029'):
                key = 'p000002' if n == 50 else 'p000003'
                paragraph = ET.SubElement(part,T+'p',{ID:PREFIX+key})
            (paragraph if paragraph is not None else part).append(block)
            if record['id'] in ('cal-v1-b000021','cal-v1-b000033'):
                paragraph = None
            block.tail = '\n'
            blocks[zone] = block
            rows.append(record)
        qa['inferredNoteTargets'] += attach_margins(rows,boxes,blocks)
        result.extend(rows)
    join_regions(result,blocks,markers,qa)
    qa['styleJoins'] = continuous_styles(result)
    line_ids = [line[1] for b in result for line in b['lines']]
    unused = sorted(set(boxes)-set(line_ids)-set(blocks))
    require(len(line_ids)==len(set(line_ids))==52899,'Missing or duplicate source lines')
    require(len(blocks)==len(result)==8896,'Missing or duplicate text regions')
    require(len(unused)==4 and sample.keys()<=blocks.keys(),'Unexpected empty regions')
    qa.update(surfaces=len(pages),regions=len(result),lines=len(line_ids),emptyRegions=unused,
              transcriberComments=len(comments)+1,
              retainedDivisionMarks=sum(b['text'].count('¬') for b in result if b['role']!='fw'))
    root.extend([header(curated,comments),facs,text])
    keys = [x.get(ID) for x in root.iter() if x.get(ID)]
    require(len(keys)==len(set(keys)),'Duplicate TEI identifiers')
    keyset = set(keys)
    for el in root.iter():
        for attr in ('facs','who','target'):
            for target in el.get(attr,'').split():
                require(target.startswith('#') and target[1:] in keyset,'Dangling TEI reference '+target)
    xml = ET.tostring(root,encoding='utf-8',xml_declaration=True)
    require(b'files.transkribus.eu' not in xml,'Source service URL escaped into TEI')
    return xml,result,qa
