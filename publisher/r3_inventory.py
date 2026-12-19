"""Check a pinned witness, including every image. Never update a pin in place."""
import argparse
import hashlib
import json
from pathlib import Path
from urllib.parse import unquote
from xml.etree import ElementTree as ET

from build import PROJECT, ROOT
from intake import require

SERIES=PROJECT/'review-3'/'series.json'
DOC=ROOT/'docs'/'edition'


def image_dir(number):
    cfg=PROJECT/('v%02d'%number)/'work.json' if number!=1 else PROJECT/'work.json'
    return ROOT/json.loads(cfg.read_bytes())['directory']


def inventory(spec, create=False, text_only=False):
    v=spec['number']
    src=image_dir(v)
    path=DOC/f'volume-{v:02}.sha256'
    expected={} if create else {name:h for h,name in
        (line.split('  ',1) for line in path.read_text(encoding='utf8').splitlines())}
    require(not create or not text_only, 'New inventories require original images')
    paths=[src.with_suffix('.xml'),src/'metadata.xml',src/'mets.xml']
    filemap={}
    for item in ET.parse(src/'mets.xml').iterfind('.//{*}file'):
        if item.get('MIMETYPE')!='image/jpeg':
            continue
        n=int(item.get('SEQ'))
        file=unquote(item.find('{*}FLocat').attrib['{http://www.w3.org/1999/xlink}href'])
        require(item.get('ID')==f'IMG_{n}' and n==len(filemap)+1 and
                Path(file).name==file and file.endswith('.jpg') and file.startswith(f'{n:04}_') and
                item.get('CHECKSUMTYPE')=='MD5','Review METS image order and paths')
        filemap[file]=item.get('CHECKSUM').lower()
    require(len(filemap)==spec['leaves'],'Unexpected image count')
    paths.extend(src/f for f in filemap)
    paths.extend((src/'page'/(Path(f).stem+'.xml')) for f in filemap)
    actual={f for f in src.rglob('*') if f.is_file() and not f.name.startswith('.')}
    require(not actual.difference(paths),'Inspect unlisted files in '+str(src.name))
    missed=0
    hashes={}
    for file in paths:
        rel=file.relative_to(src.parent).as_posix()
        if text_only and file.suffix=='.jpg' and not file.exists():
            missed+=1
            hashes[rel]=expected[rel]
            continue
        require(file.is_file() and not file.is_symlink(),'Missing or indirect source '+rel)
        raw=file.read_bytes()
        hashes[rel]=hashlib.sha256(raw).hexdigest()
        if file.suffix=='.jpg':
            require(hashlib.md5(raw).hexdigest()==filemap[file.name], 'JPEG differs from METS '+rel)
        if not create:
            require(expected.get(rel)==hashes[rel],'Changed source '+rel)
    if create:
        with path.open('x',encoding='utf8',newline='\n') as out:
            for name,h in sorted(hashes.items()):
                out.write(h+'  '+name+'\n')
    else:
        require(hashes==expected,'Inventory contents differ')
    return dict(files=len(hashes),verified=len(hashes)-missed,missingImages=missed,
                inventorySHA256=hashlib.sha256(path.read_bytes()).hexdigest(),
                mets=hashes[src.name+'/mets.xml'])


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--create',type=int,help='Create a new inventory for the specified volume only')
    opts=parser.parse_args()
    specs=json.loads(SERIES.read_bytes())['volumes']
    if opts.create is not None:
        specs=[s for s in specs if s['number']==opts.create]
        require(len(specs)==1,'Unknown volume')
    for s in specs:
        print(s['roman'],inventory(s,create=opts.create is not None))
