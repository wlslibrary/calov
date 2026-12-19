"""Mount Volume II in an existing private dashboard Worker. No network access.

Keep the deployed read-only module for rollback. The optional replacement
fragments fit only the unbundled dashboard.mjs template, replacing its single
'export default {' line. They are not Workers on their own.
"""
import argparse
from base64 import b64encode
from hashlib import sha256
import json
import gzip
import os
from pathlib import Path
import re
import runpy

from dashboard import assets, CHUNK, HERE, require
from import_scans import scan_rows, METS as FIRST_METS

ROOT = HERE.parent
COMMIT = 'e837f44ed4f7de2e1048d6399f4ae3a293be9a49'
FOLDER = ROOT / ('sources/Systema-Locorum-Theologicorum-Vol-1-De-N_3926004/'
                 'Systema-Locorum-Theologicorum-Vol-2-De-C_3978183/Systema-Locorum-Theologicorum-Vol-2-De-C')
METS = '1a449111fd4ae32bb931c75736b3fc4678a08293fe1b54dcbb8c4fe7721f438b'
SIZES = '756015bd62826a5cb77512c9232e15fecbe2be73eb7e9c9b74bbd105806980d5'
COUNT = 726
EXPORT = 'export default {'
START = '// Begin mounted Calov Volume II'
END = '// End mounted Calov Volume II\nconst volumeOne = {'
LIMITED = r'// BEGIN LIMITED STAGING.*?// END LIMITED STAGING'
DASHBOARD = (HERE/'dashboard.mjs').read_text(encoding='utf-8')
GUARD = "if(!['GET','HEAD'].includes(request.method))"


def compact(value):
    return json.dumps(value, separators=(',',':'))


def once(text, key, replacement):
    require(text.count(key)==1, 'Review template change at '+key[:50])
    return text.replace(key,replacement)


def source_module(inventory, stage):
    rows = scan_rows(FOLDER, METS, SIZES, COUNT, inventory)
    raw = (HERE/'import-scans.mjs').read_text(encoding='utf-8')
    # Keep the Volume I importer and its commit pin stable. Only the signed-in
    # dashboard variant has a batch endpoint, always with same-origin POST.
    left, right = raw.split('let waitUntil = 0;')
    require(FIRST_METS in left and '/* PINNED_SCAN_INVENTORY */[]' in left,
            'Review scan importer template')
    url = f'https://raw.githubusercontent.com/wlslibrary/calov/{COMMIT}/{FOLDER.relative_to(ROOT).as_posix()}/'
    code = (f'const SCANS = {compact(rows)};\nconst RELEASE = {compact(METS)};\n'
            f'const SOURCE = {compact(url)};\nlet waitUntil = 0;')
    if not stage:
        right = right.split('async function readBatch(')[0]
    right = right.replace('export async function', 'async function')
    right = right.replace('{fatal:true}', '{fatal:true,ignoreBOM:false}')
    right = once(right, '/v01/', '/v02/').replace('1346',str(COUNT))
    require('SCANS.length!==726' in right, 'Check image bounds')
    return code+right


def image_form():
    form = runpy.run_path(str(HERE/'scan-stage.py'))['FORM']
    form = once(form, 'Volume I', 'Volume II')
    form = once(form, '1,346', str(COUNT))
    form = once(form, '1347-start', str(COUNT+1)+'-start').replace('1346',str(COUNT))
    return 'const transfer = '+compact(form)+';\n'


IMPORT_ROUTE = """if(url.pathname==='/_import' && !url.search){
        if(request.method==='POST'&&request.headers.get('origin')===url.origin)return await importScans(request,env);
        if(request.method!=='GET')return empty(403);
        return protect(new Response(transfer,{headers:{'Content-Type':'text/html; charset=utf-8',
          'Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}}));
      }"""


def volume_service(inventory, index, packets, stage):
    prefix = source_module(inventory,stage)
    template = once(DASHBOARD, 'const settings = /* SETTINGS */{};', '')
    if stage:
        # Reuse the same JWT, email and host checks. Only the two temporary
        # transfer paths enter this handler. Both readers continue as before.
        prefix += image_form()
        template = template.split(GUARD)[0]+IMPORT_ROUTE+"""
      return empty(404);
    } catch { return empty(503) }
  }
};
"""
        if not packets:
            template = re.sub(LIMITED,'',template,flags=re.S)
        # No site assets are served by the temporary transfer handler.
        start = template.index('async function asset(')
        end = template.index('// BEGIN LIMITED STAGING' if packets else EXPORT)
        template = template[:start]+template[end:]
        index = {}
    else:
        template = re.sub(LIMITED,'',template,flags=re.S)
        access = """if(['/', '/index.html', '/manifest.json'].includes(url.pathname))
        return await asset('/first'+(url.pathname==='/'?'/index.html':url.pathname),head,env.SCANS);
      """ if '/first/index.html' in index else ''
        access += """if(url.pathname==='/v02')return protect(new Response(null,{status:307,headers:{Location:'/v02/'+url.search}}));
      if(url.pathname.startsWith('/v02/') && !url.pathname.startsWith('/v02/first/'))return await asset(url.pathname.slice(4),head,env.SCANS);"""
        template = once(template, "if(!url.pathname.startsWith('/media/'))return await asset(url.pathname,head,env.SCANS);",access)
        template = template.replace('v01','v02').replace('>1346','>'+str(COUNT))
        require('>726' in template and '/stage' not in template and '/_import' not in prefix,
                'Unexpected bounds or staging route')
    for key,value in [('/* DIRECTORY */{}',index),('/* PACKETS */[]',packets),('/* CHUNK */0',CHUNK)]:
        template = once(template, key, compact(value))
    require(template.index('if(!await allowed(request,env))') < template.index(
            "if(url.pathname==='/_import'" if stage else GUARD), 'Require Access before routing')
    return '(() => {\n'+prefix+'\n'+once(template,EXPORT,'return {')+'\n})();'


def mount(handler, stage, first=False):
    if stage:
        match = "p==='/_import'||p==='/stage'||p.startsWith('/stage/')"
    else:
        match = "p==='/v02'||p.startsWith('/v02/')||p.startsWith('/media/v02/')"
        if first:
            match += "||p==='/'||p==='/index.html'||p==='/manifest.json'"
    return f"""{START}
const volumeTwo = {handler}
export default {{
  async fetch(request,bindings) {{
    const p = new URL(request.url).pathname;
    if({match})return volumeTwo.fetch(request,bindings);
    return volumeOne.fetch(request,bindings);
  }}
}};
{END}"""


def baseline(text):
    require('/_import' not in text and '/stage' not in text, 'Use a trusted read-only release')
    if START in text:
        require(text.count(START)==1 and text.count(END)==1,'Review previous Volume II block')
        text = text.split(START)[0]+EXPORT+text.split(END)[1]
    auth = (HERE/'worker.mjs').read_text(encoding='utf-8').split(EXPORT)[0]
    auth = once(auth,'!!claims.email','claims.email.toLowerCase() === env.REVIEW_EMAIL.toLowerCase()')
    expected = re.sub(LIMITED,'',DASHBOARD,flags=re.S).split(EXPORT)[1].strip()
    require(text.startswith(auth) and FIRST_METS in text and 'const settings = ' in text and
            text.count(EXPORT)==1 and text.split(EXPORT)[1].strip()==expected,
            'Use a trusted Volume I dashboard.py read-only module with its original Access checks')
    return text


def verify_site(site):
    manifest = json.loads((site/'manifest.json').read_bytes())
    require(manifest.get('sourceCommit')==COMMIT,'Unexpected Volume II source revision')
    index, chunks = assets(site)
    inventory = manifest['sha256']
    require(set(index)=={'/'+path for path in inventory}|{'/manifest.json'},'Site inventory mismatch')
    for path,digest in inventory.items():
        require(sha256((site/path).read_bytes()).hexdigest()==digest, 'Changed asset '+path)
    require(all(f'/read/{n:04d}.html' in index for n in range(1,COUNT+1)),
            'Incomplete Volume II basic edition')
    require(0<len(chunks)<=999,'Review staging packet count')
    return index,chunks


def add_navigation(first, index, chunks):
    """Overlay just the Volume I shell and manifest. Keep all text and scans pinned."""
    manifest = json.loads((first/'manifest.json').read_bytes())
    receipt = json.loads((ROOT/'docs/edition/volume-01-review-2.json').read_bytes())
    require(manifest['revision']==receipt['revision'] and
            manifest['sourceCommit']==receipt['sourceCommit'], 'Unexpected first edition')
    for name, fingerprint in manifest['sha256'].items():
        require(sha256((first/name).read_bytes()).hexdigest()==fingerprint,
                'Changed first-edition asset: '+name)
    head = (first/'index.html').read_bytes()
    require(b'/v02/' in head and receipt['revision'].encode() in head, 'Missing second volume link')
    stream=bytearray(b''.join(chunks))
    for name in ('index.html','manifest.json'):
        payload = gzip.compress((first/name).read_bytes(),compresslevel=7,mtime=0)
        index['/first/'+name] = [len(stream),len(payload)]
        stream.extend(payload)
    return [stream[n:n+CHUNK] for n in range(0,len(stream),CHUNK)]


def generate(args):
    out = args.out.resolve()
    require(not out.is_relative_to(ROOT) and not args.out.is_symlink(),'Keep private output outside the checkout')
    out.mkdir(parents=True,mode=0o700,exist_ok=True)
    require(not any(out.iterdir()),'Use an empty private output directory')
    out.chmod(0o700)
    index, chunks = verify_site(args.site.resolve()) if args.site else ({},[])
    if args.first_site:
        require(args.site, 'A reader build is required for the volume menu')
        chunks = add_navigation(args.first_site.resolve(),index,chunks)
    packets = [[sha256(c).hexdigest(),len(c)] for c in chunks]
    if args.previous:
        require(not args.previous.resolve().is_relative_to(ROOT),'Keep previous deployment outside checkout')
        previous = args.previous.read_text(encoding='utf-8')
        base = baseline(previous)
    for stage in ([True,False] if args.site else [True]):
        name = 'stage-update' if stage else 'read-only'
        block = mount(volume_service(args.inventory,index,packets,stage),stage,bool(args.first_site))
        if args.previous:
            if stage and START in previous:
                # Continue to serve *both* earlier volumes through a text update.
                block = block.replace('volumeTwo','incomingII').replace('volumeOne','currentEdition')
                block = block.replace(START,'// Begin temporary staging').replace(
                    '// End mounted Calov Volume II','// End temporary staging')
                bundle = once(previous,EXPORT,block)
            else:
                bundle = once(base,EXPORT,block)
            (out/f'{name}.mjs').write_text(bundle,encoding='utf-8')
        else:
            (out/f'{name}.fragment').write_text(block,encoding='utf-8')
    for n,chunk in enumerate(chunks,1):
        payload = f'{n:03d}:'.encode()+b64encode(chunk)
        require(len(payload)<=300000, 'Packet too large')
        (out/f'{n:03d}.txt').write_bytes(payload)
    print(f'Volume II · {COUNT} originals · {len(index)} site assets · {len(packets)} packets')
    if not args.previous:
        print('Fragments only. Replace the single export default { in the original read-only dashboard Worker.')
    if not args.site:
        print('Scan transfer only. Restore the prior read-only Worker immediately after verification.')


if __name__=='__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    src = cli.add_mutually_exclusive_group(required=True)
    src.add_argument('--site',type=Path,help='Volume II private build site directory')
    src.add_argument('--scans-only',action='store_true',help='Only enable the temporary image transfer')
    cli.add_argument('--first-site',type=Path,help='Mount linked Volume I navigation over the original Review 2 data')
    cli.add_argument('--out',type=Path,required=True)
    cli.add_argument('--inventory',type=Path,help='Pinned Git tree with file sizes if JPEGs are absent')
    cli.add_argument('--previous',type=Path,help='Trusted running dashboard read-only.mjs. Without this file produce fragments only.')
    os.umask(0o077)
    generate(cli.parse_args())
