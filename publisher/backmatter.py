"""Project the image-based Volume II and III supplements after checking the unmodified export."""
from collections import defaultdict
from hashlib import sha256
import json
import re
import xml.etree.ElementTree as ET

import build
import english
from latin_volume import T, ID, require
import volume_ai as ai
import volume_entities as patterns

RUN='calov-v02-supplement-001'
WHEN='2026-12-18'
METHOD=dict(id=RUN,agent='OpenAI Codex (GPT-6)',
            method='Direct reading of page images with provisional index headings, citations and printed locators')
THIRD=dict(METHOD,id='calov-v03-supplement-001')
BACK=build.PROJECT/'v02'/'supplement'
FURNITURE={'signature','page-number','catchword','header'}
PRINTED=re.compile(r'(?<![A-Za-z])(?:p(?:ag)?[.:]?\s*)(\d{1,4}(?:\s*[,.:]\s*\d{1,4})*)',re.I)
BOOKS={book:title for book,title,_ in patterns.ALIASES.values()}
BOOKS.update(Judg='Judges',Sir='Sirach',**{'2Macc':'2 Maccabees'})

def zone(parent,kind,key,rect,boxes):
    x,y,X,Y=rect
    require(0<=x<X and 0<=y<Y and key not in boxes,'Check image coordinates '+key)
    boxes[key]=rect
    return ET.SubElement(parent,T+'zone',{ID:key,'type':kind,'resp':'#ai-scans','cert':'low',
        'points':f'{x},{y} {X},{y} {X},{Y} {x},{Y}'})

def region(div,surface,page,work,uid,row):
    boxes={}
    rects=row['boxes']
    require(all(r[2]<=page['width'] and r[3]<=page['height'] for r in rects),'Zone exceeds surface')
    left,top,right,bottom=zip(*rects)
    key=uid+'-region'
    reg=zone(surface,'region',key,[min(left),min(top),max(right),max(bottom)],boxes)
    typ=row['kind']
    tag='fw' if typ in FURNITURE else 'ab'
    role='chapter-heading' if typ=='heading' else typ
    node=ET.SubElement(div,T+tag,{ID:uid,'type':role,'facs':'#'+key,'resp':'#ai-scans','cert':'low'})
    if row['column']:
        node.set('n',str(row['column']))
    joined=False
    for i,(label,rect) in enumerate(zip(row['latin'],rects,strict=True),1):
        line=uid+f'-l{i:02}'
        zone(reg,'line',line,rect,boxes)
        lb=ET.SubElement(node,T+'lb',facs='#'+line)
        if joined:
            lb.set('break','no')
        joined=i<len(rects) and label.endswith(('-', '¬')) and len(label)>1
        lb.tail=label[:-1] if joined else label
    node.tail='\n'
    b=build.text_record(node,page,boxes,work)
    if row.get('question'):
        b['indexQuestion']=row['question']
    b.update(transcription=THIRD['id'] if work['volume']==3 else RUN,sourceColumn=row['column'],verification='pending')
    if row.get('correction'):
        b['correction']=row['correction']
    if row.get('scripture'):
        b['printedScripture']=row['scripture']
    if row.get('heading'):
        b['indexTerm']=row['heading']
    if row.get('otherPages'):
        b['otherPages']=row['otherPages']
    if row.get('note'):
        b['readingNote']=row['note']
    return b,node

def targets(work,records):
    """Resolve only unambiguous body pages. Keep the printed error even if a repair looks likely."""
    bypage=defaultdict(list)
    for b in records:
        if b['part']=='body' and b['role']!='fw':
            bypage[b['seq']].append(b)
    numbered={}
    for p in work['pages']:
        if p['seq'] not in bypage:continue
        number=p.get('expectedPrinted',p.get('printed'))
        if number and str(number).isdigit():
            require(int(number) not in numbered,'Ambiguous body sequence')
            numbered[int(number)]=p
    return numbered,bypage

def link(b,start,end,number,numbered,bypage,line=None):
    quote=b['text'][start:end]
    p=numbered.get(number)
    if p is None:
        b.setdefault('unresolvedPages',[]).append(dict(page=number,form=quote,start=start))
        return
    destination=bypage[p['seq']][0]
    note=f'Printed reference to p. {number}. '
    kind='index'
    if line:
        kind='erratum'
        note+=f'Erratum for line {line}. Check the scan before applying the correction. '
        rows=[r for r in bypage[p['seq']] for _ in r['lines']]
        pos={'ult.':-1,'penult.':-2,'antepen.':-3}.get(line)
        if line.isdecimal():pos=int(line)-1
        if pos is not None and -len(rows)<=pos<len(rows):
            destination=rows[pos]
            note+='Line placement estimated from body lines. '
    if p.get('expectedPrinted'):
        note+='Destination inferred from sequence. Its recorded page label differs. '
    note+='Human verification pending.'
    b.setdefault('links',[]).append(dict(id='ref-'+b['id']+'-'+str(start),quote=quote,
        kind=kind,start=start,end=end,page=number,target=destination['id'],note=note,
        review='candidate',run=RUN))

def identify(additions,authorities,work,records,lexicon):
    run=THIRD['id'] if work['volume']==3 else RUN
    numbered,bypage=targets(work,records)
    byid={b['id']:b for b in records}
    known={a['id']:a for a in authorities}
    scriptures={(v['book'],v['chapter'],v['first'],v['last']):a['id'] for a in authorities if (v:=a.get('bible'))}
    def mark(b,lo,hi,key,label,kind,info,bible=None):
        if hi<=lo:return
        if any(m['start']<hi and m['end']>lo for m in b.get('links',[])+b['mentions']):return
        if key not in known:
            a=dict(id=key,label=label,kind=kind,terms=[],topics=[],review='candidate',run=run,info=info)
            if bible:a['bible']=bible
            authorities.append(a)
            known[key]=a
        a=known[key]
        term=b['text'][lo:hi]
        a['terms'].append([b['zone'],term])
        hit=dict(id=f"idx-{b['id']}-{lo}",entity=key,kind=kind.lower(),form=term,
                 start=lo,end=hi,run=run,review='candidate')
        if bible:hit.update(bible)
        if kind=='Concept':hit['concept']=key
        b['mentions'].append(hit)
    for b in additions:
        if b['role']=='fw':continue
        t=b['text']
        if c:=b.get('correction'):
            match=re.match(r'(?:(?:p|pag)\.\s*\d+\.?\s*)?(?:(?:lin|l)\.\s*(?:[0-9]+(?:\[\?\])?|\w+)[.:]?|ad marginem\.|ibid\.)',t,re.I)
            require(match,'Check erratum locator '+t)
            link(b,0,match.end(),c['page'],numbered,bypage,c['line'])
        elif b['part']=='index':
            for m in PRINTED.finditer(t):
                if m[0]=='p5.76':
                    b.setdefault('unresolvedPages',[]).append(dict(page=None,form=m[0],start=m.start()))
                    continue
                for digit in re.finditer(r'\d+',m[1]):
                    start=m.start(1)+digit.start() if digit.start() else m.start()
                    link(b,start,m.start(1)+digit.end(),int(digit[0]),numbered,bypage)
            for start,number in b.get('otherPages',[]):
                end=start+len(str(number))
                require(t[start:end]==str(number),'Check secondary page reference '+b['id'])
                link(b,start,end,number,numbered,bypage)
            if 'links' in b:b['links'].sort(key=lambda m:m['start'])
            if work['volume']==3:
                # A single printed locator can refer to one of several headings on a page.
                for pos,item in enumerate(b.get('links',[])):
                    item['run']=run
                    target=None
                    if not pos and 'indexQuestion' in b:
                        target=b['indexQuestion']
                    elif not b.get('indexQuestion'):
                        target={(1276,32):'cal-v3-x0061-08' if 'distingvitur' in t else None,(1280,575):'cal-v3-x0414-07',
                                (1281,574):'cal-v3-x0615-06'}.get((b['seq'],item['page']))
                    if target:
                        dest=byid[target]
                        require(dest['part']=='body','Missing index destination')
                        item['target']=target
                        item['note']=(b.get('readingNote') or 'Linked to the corresponding heading.')+' Check against the scan.'
                if 'indexQuestion' in b:
                    m=re.match(r'Q\w*\.?(?:\s+[IVXL]+\.?)(?:\s*&\s*[IVXL]+\.?)?',t)
                    require(m,'Missing question rubric')
                    b['discourse']=[dict(id='cue-'+b['id'],role='question',start=0,end=m.end(),
                        run=run,evidence=m[0],review='candidate',method='index rubric')]
        if refs:=b.get('printedScripture'):
            # A printed abbreviation or an ibidem may inherit book and chapter.
            book,ch,v=refs[0].split('.')
            ch,v=int(ch),int(v)
            last=v
            for other in refs[1:]:
                if other==f'{book}.{ch}.{last+1}':last+=1
                else:break
            key=scriptures.get((book,ch,v,last),f'bib-{book.lower()}-{ch}-{v}'+(f'-{last}' if last!=v else ''))
            label=f'{BOOKS.get(book,book)} {ch}:{v}'+(f'–{last}' if v!=last else '')
            bible=dict(scheme='pilot',book=book,chapter=ch,first=v,last=last)
            m=re.match(r'^(?:[Ii]bid\w*[.:]?|[Ii]b[.:]|.{0,28}?\d+(?:[.,]\d+)*[.:]?)',t)
            stop=m.end() if m else len(t.split()[0])
            if t[0].isdigit():
                nums=list(re.finditer(r'\d+',t[:35]))
                if len(nums)>1:stop=nums[1].end()
            info='Historical Scripture index reference. Check the printed numbering.'
            if len(refs)>1 and last==v:
                # Separate spans for Num. 22:20,35, Luke 15:18,20 and Ps. 14:1 / 53:1.
                book2,ch2,v2=refs[1].split('.')
                ch2,v2=int(ch2),int(v2)
                stop=re.search(r'\d+\.',t).end()
                lo=t.index('LIII.') if ch!=ch2 else stop
                hi=t.index(str(v2)+'.',lo)+len(str(v2))+1
                key2=scriptures.get((book2,ch2,v2,v2),f'bib-{book2.lower()}-{ch2}-{v2}')
                label2=f'{BOOKS.get(book2,book2)} {ch2}:{v2}'
                mark(b,lo,hi,key2,label2,'Scripture',info,
                     dict(scheme='pilot',book=book2,chapter=ch2,first=v2,last=v2))
            mark(b,0,stop,key,label,'Scripture',info,bible)
        if term:=b.get('indexTerm'):
            require(t.startswith(term),'Index term differs from the image reading '+b['id'])
            kind='Index heading' if b['seq']<706 else 'Concept'
            key='v2-'+('author-' if kind=='Index heading' else 'subject-')+sha256(term.encode()).hexdigest()[:16]
            mark(b,0,len(term),key,term,kind,
                 'Printed heading in Index III. Identity requires review.' if kind=='Index heading' else
                 'Printed headword in Index IV. The historical grouping may cover several senses.')
        if b['seq']<684:
            m=re.match(r'(?:QV[AÆ]ESTIO|Q(?:uæst)?\.|Concl(?:us)?\.)\s*[IVXLCDM]+\.?',t,re.I)
            if m:
                role='question' if t[0].lower()=='q' else 'conclusion'
                b['discourse']=[dict(id='cue-'+b['id'],role=role,start=0,end=m.end(),
                    run=run,evidence=m[0],review='candidate',method='index rubric')]
    patterns.enrich(additions,authorities,work['pages'],patterns=lexicon[0],lex=lexicon[1],run=run)
    known.update({a['id']:a for a in authorities})
    for b in additions:
        used=set()
        for m in b['mentions']:
            if (concept:=m.get('concept')) and concept not in used:
                used.add(concept)
                b['topics'].append(dict(id='sub-'+m['id'],role='reference',concept=concept,
                    evidence=m['form'],run=run,review='candidate'))
                known[concept].setdefault('topics',[]).append([b['zone'],'reference'])

def add_links(root,extra,nodes,authorities):
    """Keep stand-off links in the TEI alongside the more detailed JSON-LD selectors."""
    stand=ET.Element(T+'standOff')
    root.insert(2,stand)
    catalog={a['id']:a for a in authorities}
    kinds=set()
    tags=ET.SubElement(root.find('.//'+T+'encodingDesc'),T+'classDecl')
    scheme=ET.SubElement(tags,T+'taxonomy',{ID:'backmatter-terms'})
    groups={}
    for b in extra:
        entities=list(dict.fromkeys(m['entity'] for m in b['mentions']))
        for code in entities:
            if code in kinds:continue
            kinds.add(code)
            a=catalog[code]
            cat=ET.SubElement(scheme,T+'category',{ID:'term-'+code})
            ET.SubElement(cat,T+'catDesc').text=a['kind']+' · '+a['label']
        if entities:nodes[b['id']].set('ana',' '.join('#term-'+code for code in entities))
        for m in b.get('links',[]):
            if m['kind'] not in groups:
                groups[m['kind']]=ET.SubElement(stand,T+'linkGrp',type=m['kind'],targFunc='entry destination',resp='#ai-scans')
            ET.SubElement(groups[m['kind']],T+'link',{ID:m['id'],'n':m['quote'],'cert':'low',
                          'target':'#'+b['id']+' #'+m['target']})
    ET.indent(stand,'  ')
    ET.indent(tags,'  ')

def extend(work,source,records,qa,authorities,coverage,ledger,lexicon):
    root=ET.fromstring(source)
    surfaces=root.find(T+'facsimile').findall(T+'surface')
    parents={el.get(ID):parent for parent in root.iter(T+'div') for el in parent.findall(T+'pb')}
    extra=[]; entries={}; boxes={}; nodes={}; receipts={}
    original=work['translations']
    third=work['volume']==3
    method=THIRD if third else METHOD
    date='2026-12-19' if third else WHEN
    first,last=(1276,1289) if third else (678,720)
    folder=build.PROJECT/'v03'/'supplement' if third else BACK
    require(len(records)==len(original)==(7856 if third else 4135) and not coverage['pending'],'Incomplete base reading')
    for n in range(first,last+1):
        page=work['pages'][n-1]
        obj=ai.read(folder/f'{n:04}.json')
        require(obj['leaf']==n and obj['entries'] and not page['blocks'],'Check supplement order')
        image=build.ROOT/work['directory']/page['filename']
        if image.exists():require(build.digest(image.read_bytes())==obj['imageSHA256'],'Changed image '+str(n))
        page['aiTranscription']=True
        page['imageSHA256']=obj['imageSHA256']
        page.pop('description',None)
        group=parents[page['id']]
        pb=group.find(f"{T}pb[@{ID}='{page['id']}']")
        index=list(group).index(pb)+1
        gap=group[index]
        require(gap.tag==T+'gap' and gap.get('reason')=='notTranscribed','Check gap on '+str(n))
        group.remove(gap)
        packet=f"v{work['volume']:02}-scan-{n:04}"
        receipts[packet]=ai.digest(obj)
        for pos,row in enumerate(obj['entries'],1):
            key=f"cal-v{work['volume']}-x{n:04}-{pos:02}"
            if row['kind']=='page-number':
                page.update(printed=row['latin'][0].rstrip('.'),printedRaw=row['latin'][0],printStatus='transcribed')
                pb.set('n',page['printed'])
                if page['printed']!=str(n-19):
                    page.update(printStatus='anomaly',expectedPrinted=str(n-19))
            b,node=region(group,surfaces[n-1],page,work,key,row)
            group.remove(node)
            group.insert(index,node)
            index+=1
            extra.append(b)
            nodes[key]=node
            item=dict(id='en-'+key,ids=[key],seq=n,text=ai.text(row['english']),note=row.get('note',''),
                      source='urn:sha256:'+english.stamp(b),resp='translator-scans',
                      packet=packet,run=method['id'],agent=method['agent'],date=date,inputSHA256=receipts[packet])
            item['status']=ai.decision_for(item,{},ledger,'draft')
            entries[key]=item
    identify(extra,authorities,work,records,lexicon)
    add_links(root,extra,nodes,authorities)
    records.extend(extra)
    agents={t['resp']:(t['agent'],t['date']) for t in original}
    agents['translator-scans']=(method['agent']+' · image supplement',date)
    work['translations']=original+list(entries.values())
    visible={t['ids'][0]:t for t in work['translations']}
    meta=work['english']
    meta.update(total=len(records),translated=len(visible),version='0.4.0+'+ai.digest([work['snapshot'],work['translations']])[:12])
    evidence=meta['input']
    evidence.update(readingSHA256=english.digest(''.join(english.stamp(b) for b in records)),
                    responsesSHA256=ai.digest([evidence['responsesSHA256'],receipts]))
    en=ai.xml_for(work,records,visible,agents)
    coverage.update(translated=len(visible),total=len(records),completePages=len({b["seq"] for b in records}),supplementLeaves=len(receipts))
    qa['exportUntranscribed']=qa['untranscribed']
    qa['untranscribed']=[n for n in qa['untranscribed'] if not first<=n<=last]
    stats=dict(run=method,first=first,last=last,review='pending',leaves=len(receipts),blocks=len(extra),
        segments=sum(len(b['lines']) for b in extra),notes=sum(bool(t['note']) for t in entries.values()),
        errata=sum('correction' in b for b in extra),scriptureEntries=sum('printedScripture' in b for b in extra),
        authorEntries=sum('indexTerm' in b and b['seq']<706 for b in extra),
        subjectEntries=sum('indexTerm' in b and b['seq']>=706 for b in extra),
        locators=sum(len(b.get('links',())) for b in extra),
        unresolved=sum(len(b.get('unresolvedPages',())) for b in extra))
    qa['supplement']=stats
    work['supplement']=stats
    qa.update(regions=len(records),lines=qa['lines']+stats['segments'])
    ids=[el.get(ID) for el in root.iter() if el.get(ID)]
    present=set(ids)
    require(len(present)==len(ids),'Duplicate TEI identifier')
    for el in root.iter():
        for a in ('facs','target','who','ana','resp'):
            for ref in el.get(a,'').split():
                require(ref.startswith('#') and ref[1:] in present,'Unresolved TEI pointer '+ref)
    return ET.tostring(root,encoding='utf-8',xml_declaration=True),en
