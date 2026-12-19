"""Build a private series from the pinned editorial inputs. No network or AI calls."""
import argparse
from collections import Counter
import importlib
import json
from pathlib import Path
import re
import tempfile

from build import PROJECT, ROOT, dumps, digest
from intake import require
from r3_inventory import SERIES, DOC, inventory
import review
import volume
import r3_questions, r3_english, r3_errata, r3_divisions, r3_scripture, r3_lexicon

DEFAULT=ROOT/'build-private'/'review-3'


def route(n):
    return '/' if n==1 else f'/v{n:02}/'


def save_rows(folder, tables):
    folder.mkdir(exist_ok=True,parents=True)
    for key,rows in tables.items():
        require(re.fullmatch('[a-z0-9-]+',key),'Invalid review file name')
        if not rows:
            continue
        names=list(dict.fromkeys(k for row in rows for k in row))
        for field in ('Reviewer','Date','Comments'):
            if field.lower() not in {k.lower() for k in names}:
                names.append(field)
        def fieldvalue(v):
            return json.dumps(v,ensure_ascii=False) if isinstance(v,(list,dict)) else v
        review.table(folder/(key+'.csv'),names,
                     ([fieldvalue(row.get(k,'')) for k in names] for row in rows))


def aligned(data):
    """Reject changes to the witness, English drafts or their alignment during review."""
    payload=[[b['id'],b['seq'],b['text'],b.get('originalText'),b['lines']] for b in data['passages']]
    return digest(dumps([payload,data['work']['translations']]).encode())


def prepare(spec, text_only):
    n=spec['number']
    print('Checking sources and building Volume',spec['roman'],flush=True)
    pin=inventory(spec,text_only=text_only)
    require(re.fullmatch(r'volume(?:_[a-z]+)?',spec['builder']),'Unexpected builder')
    base=importlib.import_module(spec['builder']).make_data()
    data,source,en,report,_=base
    w=data['work']
    old=json.loads((DOC/f'volume-{n:02}-review-2.json').read_bytes())
    rev=digest((digest(source)+digest(en)+digest(dumps(data).encode())).encode())
    require(rev==old['revision'] and w['sourceCommit']==old['sourceCommit']
            and report['conversion']['sourceSHA256']==old['sourceSHA256'],'Base reading changed')
    require(w['volume']==n and len(w['pages'])==spec['leaves'] and
            len(data['passages'])==spec['blocks'] and report['english']['pending']==0,
            'Check volume coverage')
    before=aligned(data)
    tables={'question-links':r3_questions.apply(data), 'errata':r3_errata.apply(data)}
    tables['english-locators']=r3_english.apply(data)
    tables['scripture-checks']=r3_scripture.apply(data)
    tables.update(r3_divisions.apply(data,report['conversion']))
    require(len(tables['question-links'])==spec['questions'] and len(tables['errata'])==spec['errata'],
            'Check question and errata totals')
    require(len(tables['word-divisions'])==len(report['conversion']['unresolvedJoins'])
            and len(tables['image-only'])+w['counts']['textPages']==spec['leaves'],
            'Incomplete scan review')
    return dict(base=base,before=before,tables=tables,spec=spec,prior=rev,pin=pin)


def validate_links(data, others, tables):
    totals=Counter()
    active={a['id'] for a in data['authorities'] if not a.get('withheld')}
    sources={b['id']:b for b in data['passages']}
    translations={t['ids'][0]:t['text'] for t in data['work']['translations']}
    for a in data['authorities']:
        for other in a.get('crossVolume',[]):
            n=other['volume']
            require(n!=data['work']['volume'] and other['target'] in others[n][0]
                    and other['authority'] in others[n][1]
                    and others[n][0][other['target']]==other['seq']
                    and other['href']==route(n)+'#'+other['target'],'Bad parallel '+a['id'])
            totals['parallels']+=1
    for b in sources.values():
        k=b['id']
        latin={r['id']:r for r in b.get('links',[])}
        require(len(latin)==len(b.get('links',[])), 'Duplicate link '+k)
        english={r['id'] for r in b.get('englishLinks',[])}
        require(english<=latin.keys() and len(english)==len(b.get('englishLinks',[])),
                'Misaligned references '+k)
        end=0
        for ref in b.get('englishLinks',[]):
            raw=translations[k].encode('utf-16-le')
            require(end<=ref['start']<ref['end']<=len(raw)//2 and
                    raw[ref['start']*2:ref['end']*2].decode('utf-16-le').strip(),
                    'Invalid English offset '+k)
            end=ref['end']
        for ref in latin.values():
            require(ref['target'] in sources and sources[ref['target']]['part']!='index','Target '+k)
            if ref.get('question') or ref['kind']=='erratum':
                require(ref['id'] in english, 'Missing bilingual link '+k)
        require(all(m['entity'] in active for m in b.get('mentions',[])+b.get('phrases',[])),
                'Inactive authority in '+k)
        totals.update(latinLinks=len(latin),englishLinks=len(english))
    for r in data['work']['readingTerms']:
        require(r['id'] in sources and sources[r['id']]['seq']==r['seq'], 'Broken glossary example')
    require(totals['latinLinks']-totals['englishLinks']==sum(
        r['Category']=='Withheld' for r in tables['english-locators']), 'Unaccounted link')
    return dict(totals)


def enrich(series,items):
    catalog=r3_lexicon.apply([item['base'][0] for item in items])
    others={i['spec']['number']:({p['id']:p['seq'] for p in i['base'][0]['passages']},
                                {a['id'] for a in i['base'][0]['authorities'] if not a.get('withheld')})
            for i in items}
    for item in items:
        data,source,en,report,_=item['base']
        spec=item['spec']
        w=data['work']
        n=spec['number']
        rows=item['tables']
        require(aligned(data)==item['before'],'Review altered the Latin or English')
        summary=validate_links(data,others,rows)
        counts=w['counts']
        for key in ('links','mentions','topics','lines','phrases','discourse'):
            counts[key]=sum(len(b.get(key,[])) for b in data['passages'])
        counts['authorities']=len(data['authorities'])
        counts['activeAuthorities']=sum(not a.get('withheld') for a in data['authorities'])
        summary.update(blocks=len(data['passages']),textPages=counts['textPages'],
            readingTerms=len(w['readingTerms']),questions=sum(bool(r['source']) for r in rows['question-links']),
            questionPageDifferences=sum(bool(r['pageDiscrepancy']) for r in rows['question-links']),
            authorityRecordsWithParallels=sum(bool(a.get('crossVolume')) for a in data['authorities']),
            tables={k:len(v) for k,v in rows.items()})
        require(summary['readingTerms'] and summary['parallels'],'Missing series comparisons')
        w.update(snapshot=f'calov-v{n:02}-review-3',edition='3',reader=series['version'],
                 volumeRoman=spec['roman'],review3=summary,
                 relatedVolumes=[dict(label='Volume '+v['roman'],href=route(v['number']))
                                 for v in series['volumes'] if v['number']!=n])
        w['coverage']=w['coverage'].replace('Volumes II–XII are outside this edition.','').strip()
        w['sourceReview']=(f"All {spec['leaves']:,} deposited PAGE XML files differ from the historic METS checksums. "
                           f"The {spec['lines']:,} original lines agree with TEI after whitespace normalization "
                           "and selection of the printed abbreviations where applicable.")
        report.update(snapshot=w['snapshot'],counts=counts,priorRevision=item['prior'],review3=summary)
        data['annotationRun']['id']=w['snapshot']
        data['annotationRun']['runs'].append(dict(id=w['snapshot']+'-editorial',agent='OpenAI Codex',
            method='Scan comparison, bilingual locator alignment, conservative Scripture review and series concordance'))
        item['summary']=summary
    return catalog


def build(out, *, offline=True, text_only=False):
    require(not text_only or not offline,'Text-only builds require --site-only')
    series=json.loads(SERIES.read_bytes())
    specs=series['volumes']
    require([v['number'] for v in specs]==list(range(1,len(specs)+1)), 'Series order')
    items=[prepare(v,text_only) for v in specs]
    catalog=enrich(series,items)
    out.mkdir(parents=True,exist_ok=True)
    require(not any(out.iterdir()),'Build in an empty folder')
    save_rows(out/'series',catalog)
    receipt=dict(date=series['date'],reader=series['version'],status='private-review',
                 seriesTables={k:len(v) for k,v in catalog.items()},volumes=[])
    for item in items:
        spec=item['spec']
        n=spec['number']
        d=out/f'v{n:02}'
        filename=f"Calov-Volume-{spec['roman']}-Reader-Review-3.html"
        volume.publish(d,offline=offline,builder=lambda:item['base'],edition=PROJECT/d.name,filename=filename)
        totals=review.export(d)
        save_rows(d/'tables',item['tables'])
        data,source,en,report,_=item['base']
        w=data['work']
        receipt['volumes'].append(dict(number=n,sourceCommit=w['sourceCommit'],revision=w['revision'],
            previous=item['prior'],snapshot=w['snapshot'],inventory=item['pin'],
            alignment=item['before'],sourceTEI=digest(source),englishTEI=digest(en),
            assets=len(json.loads((d/'site/manifest.json').read_bytes())['sha256'])+1,
            english=report['english'],review=item['summary']))
        require(totals['aligned']==spec['blocks'] and totals['questions']==spec['questions'],'Export totals')
    (out/'release.json').write_text(json.dumps(receipt,indent=2,ensure_ascii=False)+'\n',encoding='utf8')
    return receipt


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--site-only',action='store_true')
    cli.add_argument('--text-only',action='store_true',help='Allow missing JPEGs for a hosted rebuild')
    cli.add_argument('--out',type=Path,default=DEFAULT)
    args=cli.parse_args()
    out=args.out.resolve()
    require(not out.is_relative_to(ROOT) or out.is_relative_to((ROOT/'build-private').resolve()),
            'Keep generated readers private')
    require(not out.exists() or not any(out.iterdir()),'Choose a fresh output directory')
    out.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent) as staging:
        ready=Path(staging)/'release'
        build(ready,offline=not args.site_only,text_only=args.text_only)
        ready.replace(out)
    print('Private series verified',out)
