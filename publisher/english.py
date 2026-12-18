"""English side of one enrichment run. Project the translation without editing its source."""
from datetime import date
from hashlib import sha256
import json
from pathlib import Path
import re
import xml.etree.ElementTree as ET

HERE = Path(__file__).resolve().parent
TASK = HERE/'translation-task.md'
GLOSSARY = HERE.parent/'editions/calov-systema/glossary.en.json'
T = '{http://www.tei-c.org/ns/1.0}'
ID = '{http://www.w3.org/XML/1998/namespace}id'
LANG = '{http://www.w3.org/XML/1998/namespace}lang'


def check(ok, message):
    if not ok:
        raise ValueError(message)


def digest(value):
    return sha256(value.encode('utf-8')).hexdigest()


def stamp(block):
    # Include placement and marginal attachment. Exclude unstable byte offsets.
    return digest(json.dumps([block[k] for k in ('id','seq','role','target','text')],
                             ensure_ascii=False,separators=(',',':')))


def packet(data, xml):
    task = TASK.read_text(encoding='utf-8')
    glossary = GLOSSARY.read_text(encoding='utf-8')
    blocks = [{k:b[k] for k in ('id','seq','role','target','text')} for b in data['passages']]
    return dict(input=dict(snapshot=data['work']['snapshot'],masterSHA256=sha256(xml).hexdigest(),
                           readingSHA256=digest(''.join(map(stamp,blocks))),
                           taskSHA256=digest(task),glossarySHA256=digest(glossary)),
                instructions=task,glossary=json.loads(glossary),blocks=blocks)


def assemble(data, xml, draft):
    """Stage a model response as TEI. The calling command only writes to build-private/."""
    check(set(draft)=={'input','version','agent','date','entries'},'Invalid draft fields')
    check(draft['input']==packet(data,xml)['input'],'Wrong source, translation task or glossary')
    check(set(draft['entries'])=={b['id'] for b in data['passages']},'Missing or extra English block')
    date.fromisoformat(draft['date'])
    check(re.fullmatch(r'\d+\.\d+\.\d+',draft['version']) and draft['agent'].strip(),'Missing attribution')
    ET.register_namespace('',T[1:-1])
    def add(parent, tag, text=None, **atts):
        el=ET.SubElement(parent,T+tag,atts)
        el.text=text
        return el
    work=data['work']
    root=ET.Element(T+'TEI',{ID:work['slug']+'-v'+str(work['volume'])+'-en',LANG:'en'})
    header=add(root,'teiHeader')
    desc=add(header,'fileDesc')
    title=add(desc,'titleStmt')
    add(title,'title',work['title']+', '+work['volumeLabel']+' · Selected pages in English')
    add(title,'author',work['author'])
    resp=add(title,'respStmt',**{ID:'translator'})
    add(resp,'resp','AI-generated English translation and notes, pending editorial review')
    add(resp,'name',draft['agent'])
    add(add(desc,'editionStmt'),'edition','English working translation',n=draft['version'])
    pub=add(desc,'publicationStmt')
    add(pub,'p','Wisconsin Lutheran Seminary Library. Internal editorial pilot. Reuse terms pending.')
    source=add(add(desc,'sourceDesc'),'bibl')
    add(source,'title',work['title'])
    add(source,'ptr',target='source.xml')
    for key,val in draft['input'].items():
        add(source,'idno',val,type=key)
    add(add(header,'encodingDesc'),'p',
        'Each block corresponds to the continuous reading at the linked source ID. '
        'The source attribute gives the SHA-256 of its reading and location. '
        'Notes belong to the translator. Original marginalia have block type note.')
    add(add(header,'revisionDesc',status='draft'),'change','English draft for comparison with the transcription.',
        when=draft['date'],who='#translator')
    body=add(add(root,'text'),'body')
    for page in work['pages']:
        section=add(body,'div',type='page',corresp='source.xml#'+page['id'])
        blocks=[b for b in data['passages'] if b['seq']==page['seq']]
        if not blocks:
            add(section,'space',unit='page',quantity='1')
        for b in blocks:
            part=draft['entries'][b['id']]
            check(set(part) in ({'text'},{'text','note'}) and part['text'].strip(),'Empty or invalid entry '+b['id'])
            key='en-'+b['id']
            add(section,'ab',part['text'],type=b['role'],corresp='source.xml#'+b['id'],
                source='urn:sha256:'+stamp(b),resp='#translator',**{ID:key})
            if part.get('note'):
                add(section,'note',part['note'],type='translator',target='#'+key,resp='#translator')
    ET.indent(root,space='  ')
    return ET.tostring(root,encoding='utf-8',xml_declaration=True)+b'\n'


def attach(data, xml, tei, decisions, reviewed_only=False):
    """Validate one-to-one blocks, flag stale evidence, and keep decisions independent."""
    doc=ET.fromstring(tei)
    check(doc.tag==T+'TEI' and doc.get(LANG)=='en','Expected English TEI')
    meta=doc.find(T+'teiHeader')
    check(meta.find(T+'revisionDesc').get('status')=='draft','Decisions must be recorded separately')
    version=meta.find('.//'+T+'edition').get('n')
    agent=meta.findtext('.//'+T+'respStmt/'+T+'name')
    when=meta.find('.//'+T+'change').get('when')
    check(version and agent and when,'English attribution required')
    evidence={x.get('type'):x.text for x in meta.iter(T+'idno')}
    blocks={b['id']:b for b in data['passages']}
    pages=data['work']['pages']
    raw=[]
    sections=doc.findall(f"{T}text/{T}body/{T}div")
    check(len(sections)==len(pages),'Wrong page count in English')
    for p,section in zip(pages,sections):
        check(section.get('corresp')=='source.xml#'+p['id'],'English page misalignment')
        ids=[b['id'] for b in blocks.values() if b['seq']==p['seq']]
        entries=section.findall(T+'ab')
        check([t.get('corresp') for t in entries]==['source.xml#'+i for i in ids],
              'Missing, reordered or duplicate English alignment on '+p['id'])
        notes=section.findall(T+'note')
        by_target={n.get('target'):n.text for n in notes}
        check(len(by_target)==len(notes) and set(by_target)<={'#en-'+i for i in ids}
              and all(n.get('type')=='translator' and not len(n) and n.text for n in notes),
              'Unattached or invalid translation note')
        check(len(section)==len(entries)+len(notes)+(0 if ids else 1) and
              (ids or section.find(T+'space') is not None),'Unexpected English markup')
        for key,t in zip(ids,entries):
            b=blocks[key]
            check(t.get(ID)=='en-'+key and t.get('type')==b['role'] and not len(t)
                  and t.text and t.text.strip(),'Invalid English unit '+key)
            raw.append(dict(id=t.get(ID),ids=[key],seq=p['seq'],text=t.text,
                            note=by_target.get('#'+t.get(ID),''),source=t.get('source')))
    stale=[e['ids'][0] for e in raw if e['source']!='urn:sha256:'+stamp(blocks[e['ids'][0]])]
    check(not stale,'Recheck English for changed Latin blocks: '+', '.join(stale))
    current=packet(data,xml)
    check(evidence==current['input'],'Reconcile changed master, snapshot, translation task or glossary')
    ledger={}
    for row in decisions:
        check(set(row)=={'id','sha256','reviewer','date','reason','status'} and row['id'] not in ledger
              and row['status'] in ('accepted','rejected','deferred')
              and all(isinstance(v,str) and v.strip() for v in row.values()),'Invalid translation decision')
        date.fromisoformat(row['date'])
        ledger[row['id']]=row
    queue=[]
    visible=[]
    for e in raw:
        sha=digest(json.dumps([agent,e],sort_keys=True,ensure_ascii=False))
        decision=ledger.pop(e['id'],None)
        check(not decision or decision['sha256']==sha,'Stale translation decision for '+e['id'])
        status=decision['status'] if decision else 'draft'
        queue.append(dict(id=e['id'],sha256=sha,status=status))
        if status=='accepted' or (status=='draft' and not reviewed_only):
            visible.append(dict(e,status=status))
    check(not ledger,'Unknown English decision target')
    work=data['work']
    work['translations']=visible
    if visible:
        work['english']=dict(version=version,agent=agent,date=when,input=evidence,
                             total=len(raw),accepted=sum(t['status']=='accepted' for t in visible),
                             glossary=current['glossary'] if not reviewed_only else None)
    return queue
