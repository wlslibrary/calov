"""Prepare text-only AI annotation inputs and validate the returned stand-off data.

No network, credentials or text edits. The model step runs in an AI workspace.
"""
import argparse
from datetime import date
from hashlib import sha256
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
TASK = Path(__file__).with_name('annotation-task.md')
KINDS = {'Person','Organization','Place','Event','Date','Work','Scripture','Concept'}


def require(ok, msg):
    if not ok:
        raise ValueError(msg)


def fingerprint(value):
    value = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
    return sha256(value.encode()).hexdigest()


def fields(value, keys, optional=''):
    required = set(keys.split())
    require(isinstance(value, dict) and required <= set(value) <= required | set(optional.split()),
            'Expected fields '+keys+' with optional '+optional)


def nonempty(value):
    return isinstance(value, str) and bool(value.strip())


def packet(data, xml):
    w = data['work']
    pages = {p['seq']:p for p in w['pages']}
    blocks = [{**{k:b[k] for k in ('id','zone','seq','part','role','text','target')},
               'printed':pages[b['seq']]['printed']} for b in data['passages'] if b['role']!='fw']
    task = TASK.read_text(encoding='utf-8')
    source = dict(work=w['slug'], volume=w['volume'], snapshot=w['snapshot'],
                  masterSHA256=sha256(xml).hexdigest(), blocksSHA256=fingerprint(blocks),
                  taskSHA256=sha256(task.encode()).hexdigest())
    return dict(input=source, instructions=task, blocks=blocks)


def locate(block, quote, occurrence=None):
    require(nonempty(quote), 'Empty evidence')
    starts = [m.start() for m in re.finditer(re.escape(quote),block['text'])]
    if occurrence is None:
        require(len(starts)==1, 'Missing or ambiguous evidence for '+quote+' in '+block['id'])
        occurrence = 1
    require(type(occurrence) is int and 1 <= occurrence <= len(starts), 'Invalid occurrence of '+quote)
    start = starts[occurrence-1]
    return start, start+len(quote)


def attach(data, xml, proposals, decisions, reviewed_only=False):
    """Resolve each model proposal once. Only the separate decisions file can accept it."""
    fields(proposals,'status run records links')
    run = proposals['run']
    fields(run,'id agent date method input')
    require(proposals['status']=='candidate','AI output must be candidate')
    require(all(nonempty(run[k]) for k in ('agent','method','id')), 'Missing run provenance')
    date.fromisoformat(run['date'])
    request = packet(data,xml)
    require(request['input']==run['input'], 'Stale AI evidence, snapshot or task. Prepare a new packet.')
    require(isinstance(proposals['records'],list) and isinstance(proposals['links'],list), 'Expected arrays')
    require(isinstance(decisions,list),'Expected a list of editorial decisions')
    ledger = {}
    for decision in decisions:
        fields(decision,'id sha256 status reviewer date reason')
        require(all(nonempty(s) for s in decision.values()),'Incomplete editorial decision')
        date.fromisoformat(decision['date'])
        require(decision['status'] in {'accepted','rejected','deferred'}, 'Unknown decision')
        require(decision['id'] not in ledger,'Duplicate editorial decision')
        ledger[decision['id']] = decision

    by_zone = {b['zone']:b for b in data['passages'] if b['role']!='fw'}
    by_id = {b['id']:b for b in by_zone.values()}
    seen = set()
    queue = []
    def review(item):
        key = item['id']
        require(nonempty(key) and re.fullmatch('[a-z0-9]+(-[a-z0-9]+)*',key) and key not in seen,
                'Invalid or duplicate proposal ID '+str(key))
        seen.add(key)
        sha = fingerprint([run,item])
        decision = ledger.pop(key,None)
        if decision:
            require(decision['sha256']==sha, 'Stale review for '+key)
        status = decision['status'] if decision else 'candidate'
        queue.append(dict(id=key,sha256=sha,status=status))
        return status if status=='accepted' or (status=='candidate' and not reviewed_only) else None

    records = []
    for entry in proposals['records']:
        fields(entry,'id kind label info terms','topics bible')
        code,kind = entry['id'],entry['kind']
        require(kind in KINDS and nonempty(entry['label']) and nonempty(entry['info']), 'Invalid authority')
        status = review(entry)
        topics, terms = entry.get('topics',[]), entry['terms']
        require(isinstance(terms,list) and isinstance(topics,list) and (terms or topics),'No evidence for '+code)
        require(not topics or kind=='Concept', 'Topic must be a concept')
        bible = entry.get('bible',{})
        if 'bible' in entry:
            fields(bible,'scheme book chapter first last')
            require(kind=='Scripture' and bible['scheme']=='pilot' and re.fullmatch('[1-3]?[A-Za-z]+',bible['book'])
                    and all(type(bible[k]) is int and bible[k]>0 for k in ('chapter','first','last'))
                    and bible['first']<=bible['last'], 'Invalid scripture span in '+code)
        marked = set()
        for j,term in enumerate(terms,1):
            require(isinstance(term,list) and len(term) in (2,3) and term[0] in by_zone,
                    'Invalid evidence zone in '+code)
            zone,form,*position = term
            require(not position or type(position[0]) is int, 'Expected an occurrence number')
            b = by_zone[zone]
            start,end = locate(b,form,*position)
            require((zone,start,end) not in marked,'Duplicate mention in '+code)
            marked.add((zone,start,end))
            if status:
                b['mentions'].append(dict(id=f'{code}-m{j}',entity=code,
                    concept=code if kind=='Concept' else None,kind=kind.lower(),start=start,end=end,
                    form=form, prefix=b['text'][max(0,start-24):start],suffix=b['text'][end:end+24],
                    review=status,run=run['id'],**bible))
        used = set()
        for j,pair in enumerate(topics,1):
            require(isinstance(pair,list) and len(pair)==2, 'Invalid topic in '+code)
            zone,role = pair
            require(zone in by_zone and zone not in used and role in {'main-treatment','reference'},
                    'Invalid or duplicate subject in '+code)
            used.add(zone)
            if status:
                by_zone[zone]['topics'].append(dict(id=f'{code}-t{j}',concept=code,role=role,
                                                   review=status,run=run['id']))
        if status:
            records.append(dict(entry,review=status,run=run['id']))

    for link in proposals['links']:
        fields(link,'id kind zone quote target note','reading')
        status = review(link)
        require(link['zone'] in by_zone and link['target'] in by_id and nonempty(link['note']),
                'Missing reference evidence')
        b = by_zone[link['zone']]
        target = by_id[link['target']]
        require(link['kind'] in ('index','erratum') and b['part']==('index' if link['kind']=='index' else 'errata'),
                'Wrong reference type')
        start,end = locate(b,link['quote'])
        if link['kind']=='erratum' or 'reading' in link:
            locate(target,link.get('reading'))
        if status:
            b.setdefault('links',[]).append(dict(link,start=start,end=end,review=status,run=run['id']))
    require(not ledger,'Orphan editorial decisions')
    data.update(authorities=records,annotationRun=run,reviewedOnly=reviewed_only)
    return queue


def main():
    import build
    import english
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('prepare','verify'))
    parser.add_argument('--proposals',type=Path,default=build.VOLUME/'annotations.json')
    parser.add_argument('--decisions',type=Path,default=build.VOLUME/'decisions.json')
    parser.add_argument('--english-draft', type=Path, help='Stage a new English JSON response during verification.')
    args = parser.parse_args()
    out = ROOT/'build-private'
    out.mkdir(exist_ok=True)
    if args.english_draft and args.action!='verify':
        parser.error('--english-draft requires verify')
    xml = (build.VOLUME/'source.xml').read_bytes()
    base = build.project(json.loads(build.read(build.PROJECT/'work.json')),xml)
    if args.action=='prepare':
        result = packet(base,xml)
        result['english'] = english.packet(base,xml)
        name = 'annotation-input.json'
    else:
        proposals = json.loads(build.read(args.proposals))
        queue = attach(base,xml,proposals,json.loads(build.read(args.decisions)))
        translation = (english.assemble(base,xml,json.loads(build.read(args.english_draft)))
                       if args.english_draft else (build.VOLUME/'translation.en.xml').read_bytes())
        checks = english.attach(base,xml,translation,json.loads(build.read(build.VOLUME/'translation-decisions.json')))
        if args.english_draft:
            (out/'translation.en.xml').write_bytes(translation)
        result = dict(translationQueue=checks,run=proposals['run'],queue=queue,records=proposals['records'],links=proposals['links'])
        name = 'annotation-review.json'
    out = out/name
    out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(out)


if __name__ == '__main__':
    main()
