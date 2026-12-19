"""Compile the end-user reading sites and a separate private editorial queue."""
import argparse
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from build import ROOT, PROJECT, digest, dumps
from intake import require
import volume
import reader_data
import reader_tei
import editor_queue


def release(base,out):
    reviewed=json.loads((base/'release.json').read_bytes())
    settings=json.loads((PROJECT/'review-3/series.json').read_bytes())
    require(len(reviewed['volumes'])==len(settings['volumes']),'Rebuild the entire series first')
    queue=editor_queue.build(base)
    (out/'internal').mkdir(parents=True)
    (out/'internal/queue.json').write_text(dumps(queue),encoding='utf8')
    (out/'internal/evidence.json').write_text(dumps({row['id']:row['fingerprint'] for row in queue}),encoding='utf8')
    catalog=[]
    manifest=dict(reader='0.7.0',volumes=[],cases=len(queue),flagged=sum(r['group']=='check' for r in queue))
    for spec,record in zip(settings['volumes'],reviewed['volumes'],strict=True):
        n=spec['number']
        old=base/f'v{n:02}'
        data=json.loads((old/'volume-data.json').read_bytes())
        w=data['work']
        require(w['volume']==n==record['number'] and len(data['passages'])==spec['blocks'] and
                w['revision']==record['revision'],'Mismatched volume')
        source,english=[(old/'site'/w['base']/f).read_bytes() for f in ('source.xml','translation.en.xml')]
        require(digest(source)==record['sourceTEI'] and digest(english)==record['englishTEI'],'TEI changed')
        del w['revision'],w['base']
        require(digest((digest(source)+digest(english)+digest(dumps(data).encode())).encode())==record['revision'],
                'Review package changed')
        before=[(b['id'],b['text'],t['text']) for b,t in zip(data['passages'],w['translations'],strict=True)]
        reader_data.project(data)
        require(before==[(b['id'],b['text'],t['text']) for b,t in zip(data['passages'],w['translations'],strict=True)],
                'The projection changed the text')
        source,english=reader_tei.clean(source,english,data)
        w.update(reader=manifest['reader'],includeTei=True,edition='1',snapshot=f'calov-v{n:02}-reading-1')
        revision=digest((digest(source)+digest(english)+digest(dumps(data).encode())).encode())
        w.update(revision=revision,base='data/'+revision[:20]+'/')
        folder=out/f'v{n:02}'/'site'
        receipt=dict(volume=n,reader=w['reader'],revision=revision,blocks=len(before),leaves=len(w['pages']),
                     sourceTEI=digest(source),englishTEI=digest(english))
        files=volume.write_site(folder,data,source,english,receipt)
        (folder/'manifest.json').write_text(dumps(dict(receipt,sha256=files)),encoding='utf8')
        prefix='/' if n==1 else f'/v{n:02}/'
        catalog.append(dict(volume=n,roman=spec['roman'],base=prefix+w['base'],chunkSize=w['chunkSize'],
                            pages=[{k:p[k] for k in ['seq','printed','id','blocks','label']} for p in w['pages']]))
        manifest['volumes'].append(dict(receipt,review=record['revision'],assets=1+len(files)))
        print('Reader',spec['roman'],revision[:20],len(files)+1,flush=True)
    (out/'internal/catalog.json').write_text(dumps(catalog),encoding='utf8')
    (out/'release.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf8')
    subprocess.run(['node',str(ROOT/'hosting/compile.cjs'),str(out)],check=True)
    print('Private editorial cases',len(queue))


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--review',type=Path,default=ROOT/'build-private/review-3')
    cli.add_argument('--out',type=Path,default=ROOT/'build-private/reading')
    options=cli.parse_args()
    dest=options.out.resolve()
    require(not dest.exists() and (not dest.is_relative_to(ROOT) or dest.is_relative_to((ROOT/'build-private').resolve())),
            'Choose a new private output directory')
    dest.parent.mkdir(parents=True,exist_ok=True)
    with TemporaryDirectory(dir=dest.parent) as temp:
        tmp=Path(temp)/'release'
        release(options.review,tmp)
        tmp.replace(dest)
