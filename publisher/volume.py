"""Build the full private Volume I edition from its pinned export. No network calls."""
import argparse
import base64
from collections import defaultdict
from copy import deepcopy
import gzip
from html import escape
import json
from pathlib import Path
import re
import shutil
import tempfile
from urllib.parse import unquote
import xml.etree.ElementTree as ET

import build
from build import ROOT, PROJECT, VOLUME, read, digest, dumps
from intake import T, STEM, require
from outline import pages_for
from latin_volume import convert
from volume_entities import enrich
from volume_ai import integrate
from semantics import annotate, write_graph, group_candidates

OUTPUT=ROOT/'build-private'
SCRIPTS=('search.js','render.js','media.js','volume.js','app.js')
CHUNK=32


def packed(raw):
    return base64.b64encode(gzip.compress(raw,compresslevel=6,mtime=0)).decode('ascii')


def make_data():
    cfg=json.loads(read(PROJECT/'work.json'))
    pilot_xml=(VOLUME/'source.xml').read_bytes()
    pilot=build.project(cfg,pilot_xml)
    build.english.attach(pilot,pilot_xml,(VOLUME/'translation.en.xml').read_bytes(),
                         json.loads(read(VOLUME/'translation-decisions.json')),False)
    build.attach(pilot,pilot_xml,json.loads(read(VOLUME/'annotations.json')),
                 json.loads(read(VOLUME/'decisions.json')),False)
    raw=(ROOT/cfg['directory']).with_suffix('.xml').read_bytes()
    require(digest(raw)==json.loads(read(VOLUME/'intake.json'))['tei_sha256'],'Review the source checksum')
    pages=pages_for(raw,cfg)
    surfaces=ET.fromstring(raw).findall('.//'+T+'surface')
    for p,surf in zip(pages,surfaces,strict=True):
        name=unquote(surf.find(T+'graphic').attrib['url'])
        require(Path(name).name==name and name.startswith(f"{p['seq']:04}_") and name.endswith('.jpg'),'Check scan name')
        p.update(filename=name,blocks=[])
    source,records,qa=convert(raw,pilot,pages)
    work=deepcopy(pilot['work'])
    work.update(full=True,edition='0.2.0',reader='0.4.0',snapshot='calov-v01-review-2',
                pages=pages,chunkSize=CHUNK)
    authorities=deepcopy(pilot['authorities'])
    matches=enrich(records,authorities,pages,raw=raw)
    ledger=[]
    english,coverage=integrate(records,authorities,work,VOLUME/'volume-ai',ledger=ledger)
    semantic=annotate(records,authorities,pages)
    semantic.update(group_candidates(records,authorities,json.loads(read(VOLUME/'authority-groups.json'))))
    translated={t['ids'][0] for t in work['translations']}
    for b in records:
        pages[b['seq']-1]['blocks'].append(b['id'])
    for p in pages:
        p['englishCount']=sum(id in translated for id in p['blocks'])
        p['hasEnglish']=bool(p['englishCount'])
    counts={field:sum(len(b.get(field,())) for b in records) for field in ['mentions','topics','links','lines','discourse','phrases']}
    counts.update(passages=len(records),authorities=len(authorities),textPages=sum(bool(p['blocks']) for p in pages))
    work.update(counts=counts,uncertain=len(qa['unresolvedJoins']),coverage=(
        f"Volume I · {counts['textPages']:,} positions with transcription out of {len(pages):,}. "
        f"English drafts cover {coverage['completePages']:,} text pages. Linked terms are provisional. "
        "Volumes II–XII are outside this edition."))
    data=dict(work=work,passages=records,authorities=authorities,reviewedOnly=False,
              annotationRun=dict(id='calov-v01-review-2',agent='AI translation, candidate linking and discourse analysis',
                                 runs=[pilot['annotationRun'],matches['run'],semantic['run']]))
    report=dict(snapshot=work['snapshot'],counts=counts,conversion=qa,annotations=matches,semantics=semantic,english=coverage)
    return data,source,english,report,ledger


def fallback(page,blocks,translations,total=1346,*,reading=False,work=None):
    seq=page['seq']
    nav='<a href="../index.html#'+page['id']+'">Interactive edition</a>'
    for delta,label in [(-1,'Previous'),(1,'Next')]:
        if 1<=seq+delta<=total:
            nav+=f' · <a href="{seq+delta:04}.html">{label}</a>'
    body=[]
    for b in blocks:
        if b['role']=='fw':
            continue
        note='Margin · ' if b['role']=='note' else ''
        body.append(f'<p id="{b["id"]}" lang="la">{note}{escape(b["text"])}</p>')
        if b['id'] in translations:
            body.append('<details><summary>English'+('' if reading else ' · '+escape(translations[b['id']]['status']))+'</summary><p>'+
                        escape(translations[b['id']]['text'])+'</p></details>')
    label=escape(page['label'])+' · '+('Page '+escape(page['printed']) if page['printed'] else 'Leaf '+str(seq))
    if page.get('suppliedCatchword'):
        body.insert(0,'<p>The catchword in the parallel reader is provisional.</p>')
    if reading and page.get('aiTranscription'):
        body.insert(0,'<p>This section was transcribed from the scan with AI assistance.</p>')
    elif page.get('aiTranscription'):
        body.insert(0,'<p><strong>AI transcription from the scan. Human verification required.</strong></p>')
    if not body:
        body.append('<p>'+escape(page.get('description') or 'No transcription is recorded for this position.')+'</p>')
    robots='' if reading else '<meta name="robots" content="noindex,nofollow">'
    credit='<a href="'+escape(page['href'])+'">SUB Göttingen</a>'
    if reading and work and work.get('provider')=='Göttingen':
        ppn=re.search(r'PPN[0-9]+[0-9X]',work['source']).group()
        credit=('<a href="'+escape(page['href'])+'">Source scan</a> · SUB Göttingen · '
                '<a href="https://resolver.sub.uni-goettingen.de/purl?'+ppn+'">'+escape(work['shelfmark'])+'</a>')
    return ('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
            +robots+'<title>Calov · '+label+'</title>'
            '<style>body{max-width:36em;margin:2rem auto;padding:0 1rem;font:1.2rem/1.6 Georgia,serif;color:#002140}'
            'nav,summary{font:1rem system-ui}a,summary{color:#105f5b}h1{font-size:1.4em}</style>'
            '<nav>'+nav+'</nav><h1>'+label+'</h1>'+''.join(body)+'<hr><footer>WLS Library · '+('Reading edition · ' if reading else 'Private review · ')+
            credit+'</footer></html>')


def shell(data,source,english,images,offline):
    # Reader upgrades must not change the fingerprint of the Volume I text.
    # The new shell can still use all of the previous revision's data chunks.
    if not data['work'].get('review3') and data['work']['volume']==1:
        data=dict(data,work=dict(data['work'],reader='0.5.0',
                  relatedVolumes=[dict(label='Volume II',href='/v02/'),dict(label='Volume III',href='/v03/')],
                  coverage=data['work']['coverage'].replace('Volumes II–XII are outside this edition.',
                       'The search and index apply to the current volume.')))
    if not data['work'].get('review3') and data['work']['volume']==2:
        data=dict(data,work=dict(data['work'],relatedVolumes=[
                  dict(label='Volume I',href='/'),dict(label='Volume III',href='/v03/')]))
    w=data['work']
    label=escape(w["volumeLabel"])
    template=read(ROOT/'reader/index.html')
    template=template.replace('Selected pages for editorial review',label+' · Private editorial review')
    for a,b in [('sample page','page'),('<!--title--> · <!--author-->', '<!--title--> · '+label+' · <!--author-->'),('<!--count-->-page pilot',label+(' · Review 3' if w.get('review3') else ' · Review')),
                ('<meta charset="UTF-8">','<meta charset="UTF-8"><meta name="robots" content="noindex,nofollow">')]:
        template=template.replace(a,b)
    if w.get('audience')=='reader':
        template=template.replace('<meta name="robots" content="noindex,nofollow">','')
        template=template.replace(label+' · Private editorial review',label)
        template=template.replace(label+' · Review 3 <i','About this edition <i')
    if offline:
        template=template.replace('img-src data:',"img-src data: blob: file:").replace('id="records"','id="records" data-packed="gzip"')
    else:
        template=template.replace('img-src data:',"img-src 'self' data:; connect-src 'self'")
    initial='<h2>'+label+'</h2><p>Opening the private review edition…</p>'
    if w.get('audience')=='reader':
        initial='<h2>'+label+'</h2><p>Opening the reading edition…</p>'
    if not offline:
        initial+='<p><a href="read/'+str(w["opening"]).zfill(4)+'.html">Read the basic HTML edition</a></p>'
    values=dict(style='\n'.join(read(ROOT/'reader'/f) for f in ('style.css','media.css')),
                script='\n'.join(read(ROOT/'reader'/f) for f in SCRIPTS),
                source=packed(source) if offline else '',translation=packed(english) if offline else '',
                images=dumps(images),fallback=initial,count=str(len(w['pages'])),
                data=packed(dumps(data).encode()) if offline else dumps(data))
    for key in ('title','imprint','author','year','provider','volumeLabel','language','languageName'):
        values[key.lower()]=escape(str(w[key]))
    return re.sub(r'<!--([a-z]+)-->',lambda m:values[m[1]],template).encode()


def write_site(folder,data,source,english,report):
    w=data['work']
    base=folder/w['base']
    base.mkdir(parents=True)
    chunks=defaultdict(list)
    on_page=defaultdict(list)
    for b in data['passages']:
        chunks[(b['seq']-1)//CHUNK].append(b)
        on_page[b['seq']].append(b)
    for i in range((len(w["pages"])+CHUNK-1)//CHUNK):
        chunks.setdefault(i,[])
    translations={t['ids'][0]:t for t in w['translations']}
    def paired(items):
        return [translations[b['id']] for b in items if b['id'] in translations]
    for name,items in [('authorities',data['authorities'])]+[('part-'+str(n),chunk) for n,chunk in chunks.items()]:
        part=dict(revision=w['revision'],items=items)
        if name.startswith('part-'):
            part['translations']=paired(items)
        (base/(name+'.json')).write_bytes(dumps(part).encode())
    (base/'source.xml').write_bytes(source)
    (base/'translation.en.xml').write_bytes(english)
    (base/'report.json').write_bytes(dumps(report).encode())
    boot=dict(data,work=dict(w,offline=False,translations=paired(on_page[w['opening']])),passages=on_page[w['opening']],authorities=[])
    (folder/'index.html').write_bytes(shell(boot,source,english,{},False))
    reading=folder/'read'
    reading.mkdir()
    for p in w['pages']:
        (reading/f"{p['seq']:04}.html").write_bytes(fallback(p,on_page[p['seq']],translations,len(w['pages']),reading=w.get('audience')=='reader',work=w).encode())
    files={str(f.relative_to(folder)):digest(f.read_bytes()) for f in sorted(folder.rglob('*')) if f.is_file()}
    require(len(files)<20000 and max((folder/f).stat().st_size for f in files)<25*1024**2,'Static hosting limit')
    return files


def publish(output=OUTPUT,offline=True, *, builder=make_data, edition=VOLUME,
            filename="Calov-Volume-I-Review-2.html"):
    output.mkdir(exist_ok=True,parents=True)
    data,source,english,report,ledger=builder()
    w=data['work']
    stamped=digest((digest(source)+digest(english)+digest(dumps(data).encode())).encode())
    w.update(revision=stamped,base='data/'+stamped[:20]+'/')
    report['revision']=stamped
    with tempfile.TemporaryDirectory(dir=output) as tmp:
        stage=Path(tmp)
        (stage/'volume-data.json').write_bytes(dumps(data).encode())
        write_graph(data, stage/'volume-semantics.jsonld')
        (stage/'volume-review.json').write_bytes(dumps(ledger).encode())
        (stage/'volume-report.json').write_bytes((json.dumps(report,indent=2,ensure_ascii=False)+'\n').encode())
        files=write_site(stage/'site',data,source,english,report)
        inputs=[ROOT/'reader'/f for f in (*SCRIPTS,'style.css','media.css','index.html')]
        inputs+=sorted((ROOT/'publisher').glob('*.py'))+sorted((ROOT/'publisher').glob('*.md'))
        inputs+=sorted(f for f in PROJECT.rglob('*') if f.is_file() and f.suffix in ('.xml','.json')
                       and (f.parent==PROJECT or f.is_relative_to(edition) or f==VOLUME/"translation.en.xml"))
        if w.get('review3'):
            inputs+=sorted((PROJECT/'review-3').glob('*.json'))
            inputs+=sorted(PROJECT.glob('v*/reading-terms.json'))
            inputs+=sorted((ROOT/'docs/edition').glob('volume-*.sha256'))
        manifest=dict(snapshot=w['snapshot'],revision=stamped,reader=w['reader'] if w.get('review3') else '0.5.0',sourceCommit=w['sourceCommit'],
                      sourceSHA256=report['conversion']['sourceSHA256'],sha256=files,
                      inputs={str(f.relative_to(ROOT)):digest(f.read_bytes()) for f in inputs})
        (stage/'site/manifest.json').write_bytes(dumps(manifest).encode())
        if offline:
            images={}
            intake=json.loads(read(edition/'intake.json'))
            selected={p['sequence']:p['jpeg']['sha256'] for p in intake['pages']}
            if w['volume']==3:
                samples=(1,6,8,38,40,46,100,192,274,391,574,734,842,921,978,1166,1255)
                selected={n:selected[n] for n in samples}
            selected[1]=w['sourceNotice']['sha256']
            if w.get('supplement'):
                selected.update({p['seq']:p['imageSHA256'] for p in w['pages'] if p.get('aiTranscription')})
            for n,sha in selected.items():
                path=ROOT/w['directory']/w['pages'][n-1]['filename']
                if not path.exists():
                    continue
                raw=path.read_bytes()
                require(digest(raw)==sha,'Pilot image changed '+str(n))
                images[n]='data:image/jpeg;base64,'+base64.b64encode(raw).decode('ascii')
            doc=shell(dict(data,work=dict(w,offline=True)),source,english,images,True)
            (stage/filename).write_bytes(doc)
        # Limit replacement to this builder's own directory. Never delete a source checkout.
        site=output/'site'
        if site.exists():
            require((site/'manifest.json').is_file(),'Unexpected site output directory')
            site.rename(stage/'previous')
        (stage/'site').rename(site)
        for f in stage.iterdir():
            if f.is_file():
                f.replace(output/f.name)
    print('Private site',site,'·',len(files)+1,'files')
    print('Reading data',w['counts'])
    print('English',report['english'])
    if offline:
        print('Offline reader',output/filename)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--site-only',action='store_true',help='Build without the standalone reader')
    args=parser.parse_args()
    publish(offline=not args.site_only)
