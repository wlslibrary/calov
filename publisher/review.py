"""Check the complete private English edition and export aligned tables.

Run after volume.py. Outputs never enter the served directory. Read CSV as
UTF-8 and import identifiers, page labels and historic quotations as text.
"""
from collections import Counter,defaultdict
import csv
import json
from pathlib import Path
import re
import xml.etree.ElementTree as ET

import english
from english_reading import write_copy
from build import ROOT,digest
from intake import require

T='{http://www.tei-c.org/ns/1.0}'
ID='{http://www.w3.org/XML/1998/namespace}id'


def cell(x):
    # Keep literal transcription safe on import in spreadsheet programs.
    if isinstance(x,str) and x.lstrip().startswith(('=', '+', '-', '@')):
        return "'"+x
    return x


def table(path,fields,rows):
    with path.open('w',encoding='utf-8-sig',newline='') as f:
        writer=csv.writer(f)
        writer.writerow(fields)
        for row in rows:
            require(len(row)==len(fields),'Column count in '+path.name)
            writer.writerow([cell(x) for x in row])


def check_pair(d,data):
    w=data['work']
    site=d/'site'
    manifest=json.loads((site/'manifest.json').read_bytes())
    require(w['revision']==manifest['revision'],'Wrong revision')
    for path,sha in manifest['sha256'].items():
        require(digest((site/path).read_bytes())==sha,'Site asset changed '+path)
    for path,sha in manifest['inputs'].items():
        require(digest((ROOT/path).read_bytes())==sha,'Build input changed '+path)
    b={v['id']:v for v in data['passages']}
    t={r['ids'][0]:r for r in w['translations']}
    second=w['volume']==2
    third=w['volume']==3
    require(list(b)==list(t) and len(b)==len(w['translations'])==len(data['passages'])==w.get('review3',{}).get('blocks',7856+w['supplement']['blocks'] if third else 4135+w['supplement']['blocks'] if second else 8896),
            'Check English coverage, order and duplicates')
    require(len({r['id'] for r in t.values()})==len(b),'Duplicate English ID')
    require([k for p in w['pages'] for k in p['blocks']]==list(b),'Page order')
    require(sum(bool(p['blocks']) for p in w['pages'])==w.get('review3',{}).get('textPages',1283 if third else 714 if second else 1331),'Unexpected text coverage')
    folder=site/w['base']
    source_ids={e.attrib[ID] for _,e in ET.iterparse(folder/'source.xml') if ID in e.attrib}
    en=ET.parse(folder/'translation.en.xml').getroot()
    agents={n.get(ID) for n in en.iter(T+'respStmt')}
    rows=list(en.iter(T+'ab'))
    require(len(rows)==len(t),'Missing English TEI passage')
    notes=[(n.get('target'),n.text) for n in en.iter(T+'note') if n.get('type')=='translator']
    require(notes==[('#'+r['id'],r['note']) for r in t.values() if r.get('note')],'Notes out of sync')
    for page in en.iter(T+'div'):
        key=page.get('corresp','').removeprefix('source.xml#')
        require(key in source_ids,'English page target '+key)
        for node in page.findall(T+'ab'):
            r=node.get('corresp','').removeprefix('source.xml#')
            require(key==w['pages'][b[r]['seq']-1]['id'],'Unexpected page '+r)
    for (key,src),e in zip(b.items(),rows,strict=True):
        target=t[key]
        require(key in source_ids and e.get('corresp')=='source.xml#'+key,'Latin anchor '+key)
        require(e.get(ID)==target['id'] and e.text==target['text'] and e.text.strip(),'English TEI mismatch '+key)
        require(e.get('type')==src['role'] and target['seq']==src['seq'],'Wrong English role or page '+key)
        require(e.get('resp','').lstrip('#') in agents,'Unknown translator '+key)
        require(target['source']==e.get('source')=='urn:sha256:'+english.stamp(src),'Stale source '+key)
        if src['role']=='fw' and src['text'].strip().isdigit():
            require(src['text'].strip()==e.text.strip().rstrip('.'),'Misplaced page number '+key)
        if len(src['text'])>250 and src['role']!='fw':
            require(len(e.text)>len(src['text'])*.35,'Check very short English '+key)
        require(len({m['concept'] for m in src['topics']})==len(src['topics']),'Duplicate subject '+key)
        for old in src.get('supersededPatterns',[]):
            require(not any(m['entity']==old['entity'] and m['start']<old['end']
                        and old['start']<m['end'] for m in src['mentions'] if m.get('review')=='candidate'),
                    'Superseded match restored '+key)
        if 'electio Romani Regis' in src['text']:
            require(not any(m['entity']=='election' and m['form']=='electio' for m in src['mentions']),'Political election')
        if 'Steu' in src['text']:
            for m in src['mentions']:
                if m['entity']=='augustine':
                    tail=src['text'].encode('utf-16-le')[m['end']*2:].decode('utf-16-le')
                    require(not tail.startswith(' Steuch'),'Steuco and Augustine '+key)
    if third:
        extra=[v for v in b.values() if v['seq']>=1276]
        require({v['seq'] for v in extra}==set(range(1276,1290)) and len(extra)==237 and
                all(v.get('verification')=='pending' for v in extra), 'Changed index coverage')
        require(sum(v['seq']<=1275 for v in b.values())==7856,'Changed transcription')
        catch=b['cal-v3-x0978-04']
        require(catch['text']=='in' and catch.get('verification')=='pending','Review supplied catchword')
        qs=[v for v in extra if v.get('indexQuestion')]
        require(len(qs)==len({v['indexQuestion'] for v in qs})==73 and
                all(v['links'][0]['target']==v['indexQuestion'] for v in qs),'Check question links')
        require(all(b[l['target']]['part']=='body' for v in extra for l in v.get('links',[])),
                'Invalid printed locator')
        require(all(x['id'] in b and b[x['id']]['seq']==x['seq'] for x in w['readingTerms']),
                'Check reading terms')
        return b,t
    if second:
        require('middle knowledge' in t['cal-v2-x0535-04']['text'].lower(),'Check question on middle knowledge')
        added=[v for v in b.values() if v['seq']>=678]
        require({v['seq'] for v in added}==set(range(678,721)) and
                all(v.get('verification')=='pending' for v in added), 'Supplement gaps or unverified provenance')
        require(sum(v['seq']<=677 for v in b.values())==4135, 'Check original transcription')
        require(any(v.get('correction') and v.get('links') for v in added),'Check errata links')
        return b,t
    if w['volume']!=1:
        return b,t
    require('pagan' in t['cal-v1-x0179-03']['text'].lower() and
            len(t['cal-v1-x0179-03']['text'])<100 and len(t['cal-v1-x0179-04']['text'])>150,
            'Recheck the note and continuation at leaf 179')
    return b,t


def export(d=ROOT/'build-private'):
    data=json.loads((d/'volume-data.json').read_bytes())
    w=data['work']
    b,t=check_pair(d,data)
    if w.get('review3'):
        write_copy(d/('Calov-Volume-'+w['volumeRoman']+'-English-Review-3.html'),w,b,t)
    else:
        write_copy(d/('Calov-Volume-III-English-Review-2.html' if w['volume']==3 else 'Calov-Volume-II-English-Review-2.html' if w['volume']==2 else 'Calov-Volume-I-English.html'),w,b,t)
    folder=d/'tables'
    folder.mkdir(exist_ok=True)
    authorities={a['id']:a for a in data['authorities']}
    ledger={r['id']:r for r in json.loads((d/'volume-review.json').read_bytes())}
    count=Counter()
    kinds=Counter()
    passages=defaultdict(set)
    aligned=[];questions=[];notes=[];roles=[];subjects=[]
    occurrences=[];locators=[];withheld=[]
    for k,src in b.items():
        p=w['pages'][src['seq']-1]
        en=t[k]
        loc=[k,p['seq'],p['printed'],p['group'],src['role']]
        scope=src.get('scope','')
        counts=Counter()
        raw=src['text'].encode('utf-16-le')
        for layer in ('mentions','phrases','supersededPatterns','links','discourse'):
            for m in src.get(layer,[]):
                start,end=m['start'],m['end']
                quote=raw[start*2:end*2].decode('utf-16-le')
                require(quote and quote==m.get('form',m.get('quote',m.get('evidence'))),'Bad Latin offsets '+k)
                if layer=='discourse':
                    continue
                if layer=='links':
                    require(m['target'] in b,'Bad locator '+k)
                    locators.append(loc+[quote,m['target'],m['note'],m['id'],m['review']])
                    continue
                aid=m['entity']
                auth=authorities[aid]
                row=loc+[scope,layer,aid,auth['kind'],auth['label'],quote,start,end,m['id'],m['run'],
                         m.get('sourceAuthority',aid),m['review'],ledger.get(m['id'],{}).get('sha256','')]
                if layer=='supersededPatterns':
                    withheld.append(row)
                    continue
                occurrences.append(row)
                count[aid]+=1
                passages[aid].add(k)
        for m in src['topics']:
            aid=m['concept']
            passages[aid].add(k)
            kinds[aid,m['role']]+=1
            subjects.append(loc+[scope,aid,authorities[aid]['label'],m['role'],m.get('evidence',''),
                         m['id'],m.get('run',''),m['review'],len(m.get('additionalEvidence',[]))])
        for m in src.get('discourse',[]):
            counts[m['role']]+=1
            roles.append(loc+[scope,m['role'],m['evidence'],m['start'],m['end'],m['id'],m['review']])
        if scope==k and 'question' in counts:
            questions.append(loc+[src['text'],en['text'],en.get('note','')])
        note=en.get('note','')
        aligned.append(loc+[scope,src['text'],en['text'],note,en['id'],en['status'],
                 en.get('packet','pilot'),ledger.get(en['id'],{}).get('sha256',''),p['href']])
        if note:
            notes.append(loc+[note,src['text'],en['text'],en['id'],en['status'],p['href']])
    location=['Passage','Leaf','Printed label','Section','Block type']
    if w.get('supplement'):
        fields=location+['Column','Latin','English','Reading note','Scripture','Index heading',
            'Erratum page','Erratum line','Printed locator → proposed passage','Unresolved locators',
            'Proposed annotations','Source scan','Review status','Reviewer','Date','Comments']
        verification=[]
        corrections=[]
        for key,src in b.items():
            if 'transcription' not in src:continue
            p=w['pages'][src['seq']-1]
            err=src.get('correction',{})
            row=[key,p['seq'],p['printed'],p['group'],src['role'],src.get('sourceColumn') or '',
                 src['text'],t[key]['text'],t[key].get('note',''),' | '.join(src.get('printedScripture',[])),
                 src.get('indexTerm',''),err.get('page',''),err.get('line',''),
                 ' | '.join(x['quote']+' → '+x['target'] for x in src.get('links',[])),
                 ' | '.join(x['form'] for x in src.get('unresolvedPages',[])),
                 ' | '.join(x['form']+' → '+authorities[x['entity']]['label'] for x in src['mentions']),
                 p['href'],'Awaiting human verification','','','']
            verification.append(row)
            if err:corrections.append(row)
        require(len(verification)==w['supplement']['blocks']+(w['volume']==3) and len(corrections)==w['supplement']['errata'],
                'Incomplete supplement tables')
        table(folder/'verification.csv',fields,verification)
        if w['volume']==3 and not w.get('review3'):
            conversion=json.loads((d/'volume-report.json').read_bytes())['conversion']
            joins=conversion['unresolvedJoins']
            citations=conversion['pendingCitations']
            require(len(citations)==4,'Review the flagged Scripture readings')
            table(folder/'scripture-checks.csv',['Passage','Leaf','Printed reference','Withheld pattern',
                'Translation note','Source scan','Status','Reviewer','Date','Comments'],
                ([c['id'],c['seq'],c['form'],c['pattern'],t[c['id']].get('note',''),
                  w['pages'][c['seq']-1]['href'],'Awaiting human verification','','',''] for c in citations))
            readings={
                508:'Read invisibilia. The printed cue appears to read visibi-. The export reads visbi-.',
                574:'The heading ends with Patre and a stop. The next paragraph starts Egimus.',
                746:'Read tertium from ter- and the catchword tium. The next page starts nec.',
                800:'Read εὔδηλον across the break. The cue mixes Greek and Latin characters in the export.',
                823:'Read suppositorum. The next page appears to start positorum, transcribed positurum.'
            }
            require({j['seq'] for j in joins}==set(readings),'Recheck proposed joins')
            table(folder/'word-divisions.csv',['Passage','Next passage','Leaf','End','Catchword',
                'Start','Reason','Proposed reading from scan','Status','Reviewer','Date','Comments'],
                ([j['source'],j['next'],j['seq'],j['end'],j['catch'],j['start'],j['reason'],
                  readings[j['seq']],'Awaiting human verification','','',''] for j in joins))
        elif corrections and not w.get('review3'):
            table(folder/'errata.csv',fields,corrections)
    occurrence_fields=location+['Governing heading','Layer','Authority','Kind','Label','Latin form',
                  'UTF-16 start','UTF-16 end','Annotation ID','Run','Original ID','Review','Decision SHA256']
    table(folder/'occurrences.csv',occurrence_fields,occurrences)
    table(folder/'superseded.csv',occurrence_fields,withheld)
    table(folder/'locators.csv',location+['Printed reference','Destination passage','Note','ID','Review'],locators)
    table(folder/'parallel.csv',location+['Governing heading','Latin','English','Translator note','English ID','Status','Batch','Decision SHA256','Source scan'],aligned)
    table(folder/'notes.csv',location+['Translator note','Latin','English','English ID','Status','Source scan'],notes)
    table(folder/'questions.csv',location+['Latin','English','Translator note'],questions)
    table(folder/'roles.csv',location+['Governing heading','Proposed role','Exact Latin cue','UTF-16 start','UTF-16 end','Annotation ID','Review'],roles)
    table(folder/'subjects.csv',location+['Governing heading','Concept ID','Label','Relationship','Latin evidence','Annotation ID','Run','Review','Other proposals'],subjects)
    table(folder/'authorities.csv',['ID','Kind','Label','Other labels','Passages','Occurrences including nested phrases','Main treatments','Passing references','Related IDs','Description','Review'],
        ([a['id'],a['kind'],a['label'],' | '.join(a.get('aliases',[])),len(passages[k]),count[k],
         kinds[k,'main-treatment'],kinds[k,'reference'],' | '.join(a.get('related',[])),a.get('info',''),a.get('review','candidate')]
        for k,a in authorities.items()))
    summary=dict(revision=w['revision'],aligned=len(aligned),notes=len(notes),questions=len(questions),
            roles=len(roles),subjects=len(subjects),authorities=len(authorities),
            occurrences=len(occurrences),superseded=len(withheld),locators=len(locators),
            blocksExcludingFurniture=sum(r[4]!='fw' for r in aligned),
            occurrenceKinds=dict(sorted(Counter(r[8] for r in occurrences).items())),
            kinds=dict(sorted(Counter(a['kind'] for a in authorities.values()).items())),
            textLeavesWithNotes=len(set(n[1] for n in notes)),
            mainTreatments=sum(n for (k,r),n in kinds.items() if r=='main-treatment'),
            sourceWordsExcludingFurniture=sum(len(row[6].split()) for row in aligned if row[4]!='fw'),
            englishWordsExcludingFurniture=sum(len(row[7].split()) for row in aligned if row[4]!='fw'))
    (folder/'counts.json').write_text(json.dumps(summary,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
    if not w.get('review3'):
        print(json.dumps(summary,ensure_ascii=False))
    return summary


if __name__=='__main__':
    from argparse import ArgumentParser
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('--volume',type=int,choices=(1,2,3),default=1)
    opts=parser.parse_args()
    export(ROOT/'build-private'/('v03' if opts.volume==3 else 'v02' if opts.volume==2 else ''))
