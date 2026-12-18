"""Generate temporary private Worker bundles and paste packets. Makes no requests."""
import argparse
from base64 import b64encode
import gzip
from hashlib import sha256
import json
import os
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent
SITE = HERE.parent/'build-private/site'
CHUNK = 220000
HEX = '[a-f0-9]{64}'


def require(ok,why):
    if not ok:
        raise ValueError(why)


def assets(site):
    files = {'/index.html':site/'index.html'}
    for p in sorted(site.rglob('*')):
        if not p.is_file():
            continue
        name = '/'+p.relative_to(site).as_posix()
        require(p.resolve()==p and re.fullmatch(
            r'/(?:index\.html|manifest\.json|read/\d{4}\.html|data/[a-f0-9]+/[-.A-Za-z0-9_]+\.(?:xml|json))',name),
            'Review unexpected static file '+name)
        files[name] = p
    require('/manifest.json' in files and any(p.endswith('/source.xml') for p in files),'Build site first')
    content = bytearray()
    index = {}
    for name,path in files.items():
        compressed = gzip.compress(path.read_bytes(),compresslevel=7,mtime=0)
        index[name] = [len(content),len(compressed)]
        content.extend(compressed)
    return index,[content[i:i+CHUNK] for i in range(0,len(content),CHUNK)]


def importer(path):
    raw = path.read_text(encoding='utf8')
    template = (HERE/'import-scans.mjs').read_text(encoding='utf8')
    left,right = template.split('/* PINNED_SCAN_INVENTORY */[]')
    require(raw.startswith(left) and raw.endswith(right),'Use generated import_scans.py output')
    scans = json.loads(raw[len(left):-len(right)])
    require(len(scans)==1346 and all(re.fullmatch(f'{n:04d}_[A-Za-z_0-9 ]+\\.jpg',name)
            and re.fullmatch('[a-f0-9]{32}',checksum) and isinstance(size,int) and size>0
            for n,(name,checksum,size) in enumerate(scans,1)),'Invalid scan manifest')
    return raw.split('async function readBatch(')[0].replace('export async function ensureScan','async function ensureScan')


def generate(args):
    require(re.fullmatch(r'[a-z0-9-]+',args.team) and re.fullmatch(HEX,args.aud) and
            re.fullmatch(r'[^\s@]+@[^\s@]+',args.email) and re.fullmatch(r'[a-z0-9-]+(?:\.[a-z0-9-]+)+',args.host),
            'Check Access team slug, application AUD, approved email and exact review hostname')
    out=args.out.resolve()
    require(not out.is_relative_to(HERE.parent) and not args.out.is_symlink(),'Use a private output path outside the checkout')
    out.mkdir(parents=True,mode=0o700,exist_ok=True)
    require(not any(out.iterdir()),'Use a new empty output folder for each build')
    out.chmod(0o700)
    index,packets=assets(SITE)
    require(len(packets)<=999,'Excess packets')
    config=dict(ACCESS_TEAM=args.team,ACCESS_AUD=args.aud,REVIEW_HOST=args.host,REVIEW_EMAIL=args.email)
    auth=(HERE/'worker.mjs').read_text(encoding='utf8').split('export default {')[0]
    require(auth.count('!!claims.email')==1 and 'async function allowed' in auth,'Check Access handler')
    auth=auth.replace('!!claims.email','claims.email.toLowerCase() === env.REVIEW_EMAIL.toLowerCase()')
    template=(HERE/'dashboard.mjs').read_text(encoding='utf8')
    for field,value,marker in [('SETTINGS',config,'{}'),('DIRECTORY',index,'{}'),
        ('PACKETS',[[sha256(data).hexdigest(),len(data)] for data in packets],'[]'),('CHUNK',CHUNK,'0')]:
        token=f'/* {field} */'+marker
        require(template.count(token)==1,'Check dashboard template')
        template=template.replace(token,json.dumps(value,separators=(',',':')))
    bundle=auth+importer(args.importer)+template
    final=re.sub(r'// BEGIN LIMITED STAGING.*?// END LIMITED STAGING','',bundle,flags=re.S)
    require('/stage' not in final and 'importScans(' not in bundle,'Unexpected write route')
    for i,data in enumerate(packets,1):
        payload=f'{i:03d}:'.encode()+b64encode(data)
        require(len(payload)<=300000,'Packet too large')
        (out/f'{i:03d}.txt').write_bytes(payload)
    (out/'worker.mjs').write_text(bundle,encoding='utf8')
    (out/'read-only.mjs').write_text(final,encoding='utf8')
    print(f'{len(index)} assets. {len(packets)} packets. Worker {len(bundle.encode())} bytes.')


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    for arg in ('team','aud','email','host'):
        cli.add_argument('--'+arg,required=True)
    cli.add_argument('--out',type=Path,required=True)
    cli.add_argument('--importer',type=Path,default=Path('/tmp/import-scans.mjs'))
    os.umask(0o077)
    generate(cli.parse_args())
