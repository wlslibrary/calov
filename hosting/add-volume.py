"""Mount Volume II or III in an existing private dashboard Worker. No network access.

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
        access = """if(url.pathname==='/' || Object.hasOwn(directory,'/first'+url.pathname))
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


def mount(handler, stage, first=False, tail=None):
    if stage:
        match = "p==='/_import'||p==='/stage'||p.startsWith('/stage/')"
    else:
        match = "p==='/v02'||p.startsWith('/v02/')||p.startsWith('/media/v02/')"
        if first:
            match += "||p==='/'||p==='/index.html'||p==='/manifest.json'"
            if tail:
                require(re.fullmatch(r'/data/[a-f0-9]{20}/part-42[.]json',tail), 'Unexpected closing section')
                match += "||p==='"+tail+"'"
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


def verify_site(site,commit=COMMIT,count=COUNT):
    manifest = json.loads((site/'manifest.json').read_bytes())
    require(manifest.get('sourceCommit')==commit,'Unexpected source revision')
    index, chunks = assets(site)
    inventory = manifest['sha256']
    require(set(index)=={'/'+path for path in inventory}|{'/manifest.json'},'Site inventory mismatch')
    for path,digest in inventory.items():
        require(sha256((site/path).read_bytes()).hexdigest()==digest, 'Changed asset '+path)
    require(all(f'/read/{n:04d}.html' in index for n in range(1,count+1)),
            'Incomplete basic edition')
    require(0<len(chunks)<=999,'Review staging packet count')
    return index,chunks


# The initial standalone 0.5.0 deployment included its reader number in
# the Review 2 text fingerprint. Its corpus and translations are identical.
READER_050 = '9a30c66a5862ab25069f532b581f0de3428f35ade3a7a1ff0e515ce0bf3ff5fe'


def first_prefix(previous, supplied):
    if not previous:
        require(supplied, 'Set --first-data-prefix from the original dashboard directory')
        return supplied
    found=set(re.findall(r'"/data/([a-f0-9]{20})/part-\d+\.json"', previous))
    require(len(found)==1, 'Check the original Volume I directory against the deployed edition')
    prefix=found.pop()
    require(not supplied or supplied==prefix, 'Wrong active Volume I data prefix')
    return prefix


def navigation_files(first, manifest, prefix):
    original=manifest['revision']
    if prefix==original[:20]:
        return {name:(first/name).read_bytes() for name in ('index.html','manifest.json')}
    require(prefix==READER_050[:20], 'Unrecognized Volume I deployment')
    old='data/'+original[:20]+'/'
    new='data/'+prefix+'/'
    require(old+'part-0.json' in manifest['sha256'], 'Missing first text section')
    # Only the shell and manifest are overlaid. Reproduce the checksums of
    # the existing chunks and report with their original 0.5.0 stamp.
    files={}
    for name in manifest['sha256']:
        raw=(first/name).read_bytes()
        if name=='index.html' or (name.startswith(old) and name.endswith('.json')):
            require(original.encode() in raw, 'Check first-volume stamp in '+name)
            raw=raw.replace(original.encode(),READER_050.encode())
            if name=='index.html':
                require(old.encode() in raw, 'Missing first-volume data path')
                head=raw=raw.replace(old.encode(),new.encode())
        files[name.replace(old,new)]=sha256(raw).hexdigest()
    modified=dict(manifest,revision=READER_050,sha256=files)
    return {'index.html':head,'manifest.json':compact(modified).encode()}


def add_navigation(first, index, chunks, prefix):
    """Overlay navigation, its manifest and the empty closing section. Keep text and scans pinned."""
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
    overlay=navigation_files(first,manifest,prefix)
    # The last two leaves are images only. The earliest readers omitted
    # their empty section, leaving the current search unable to finish.
    closing='data/'+prefix+'/part-42.json'
    active=json.loads(overlay['manifest.json'])
    if closing in active['sha256']:
        raw=compact(dict(revision=active['revision'],items=[],translations=[])).encode()
        require(sha256(raw).hexdigest()==active['sha256'][closing], 'Review closing section')
        overlay[closing]=raw
    for name,raw in overlay.items():
        payload = gzip.compress(raw,compresslevel=7,mtime=0)
        index['/first/'+name] = [len(stream),len(payload)]
        stream.extend(payload)
    return [stream[n:n+CHUNK] for n in range(0,len(stream),CHUNK)]


def third_navigation(second, index, chunks):
    manifest = json.loads((second/'manifest.json').read_bytes())
    receipt = json.loads((ROOT/'docs/edition/volume-02-review-2.json').read_bytes())
    require(manifest['revision']==receipt['revision'] and
            manifest['sourceCommit']==receipt['sourceCommit'], 'Unexpected Volume II revision')
    for name, stamp in manifest['sha256'].items():
        require(sha256((second/name).read_bytes()).hexdigest()==stamp,'Changed Volume II asset '+name)
    require(b'/v03/' in (second/'index.html').read_bytes(),'Missing link to Volume III')
    stream=bytearray(b''.join(chunks))
    for name in ('index.html','manifest.json'):
        payload=gzip.compress((second/name).read_bytes(),compresslevel=7,mtime=0)
        index['/second/'+name]=[len(stream),len(payload)]
        stream.extend(payload)
    return [stream[n:n+CHUNK] for n in range(0,len(stream),CHUNK)]


def mount_third(index, packets, stage):
    """Add one volume without replacing either existing reader or its access checks."""
    release='31b425a0b8847235c2d0051e3f17cf54a81b3452c233c2a820c8cc0a8e75f3a1'
    inventory=json.loads((ROOT/'editions/calov-systema/v03/intake.json').read_bytes())
    require(inventory['mets_sha256']==release and len(inventory['pages'])==1294,
            'Unexpected Volume III image release')
    template=once(DASHBOARD,'const settings = /* SETTINGS */{};', 'const RELEASE='+compact(release)+';')
    if stage:
        # Only immutable reader packets are accepted. Do not reopen the image importer.
        template=template[:template.index('async function asset(')]+template[template.index('// BEGIN LIMITED STAGING'):]
        template=template.split(GUARD)[0]+"return empty(404);\n    } catch { return empty(503) }\n  }\n};"
        match="p==='/stage'||p.startsWith('/stage/')"
        index={}
    else:
        template=re.sub(LIMITED,'',template,flags=re.S)
        nav="""if(url.pathname==='/'||Object.hasOwn(directory,'/first'+url.pathname))
        return await asset('/first'+(url.pathname==='/'?'/index.html':url.pathname),head,env.SCANS);
      if(url.pathname==='/v02'||url.pathname==='/v02/'||url.pathname==='/v02/index.html')
        return await asset('/second/index.html',head,env.SCANS);
      if(url.pathname==='/v02/manifest.json')return await asset('/second/manifest.json',head,env.SCANS);
      if(url.pathname==='/v03')return protect(new Response(null,{status:307,headers:{Location:'/v03/'+url.search}}));
      if(url.pathname.startsWith('/v03/')){
        const name=url.pathname.slice(4);
        if(name.startsWith('/first/')||name.startsWith('/second/'))return empty(404);
        return await asset(name,head,env.SCANS);
      }"""
        template=once(template,"if(!url.pathname.startsWith('/media/'))return await asset(url.pathname,head,env.SCANS);",nav)
        template=template.replace('v01','v03').replace('>1346','>1294')
        template=once(template,"if(!head&&m[2]==='full.jpg')await ensureScan(Number(m[1]),env);",'')
        template=once(template,'err instanceof ScanError?err.status:503','503')
        require('/stage' not in template and '.put(' not in template and 'ensureScan' not in template,
                'Require read-only serving')
        paths=['/v03','/','/index.html','/manifest.json','/v02/','/v02/index.html','/v02/manifest.json']
        paths += [p[len('/first'):] for p in index if p.startswith('/first/data/')]
        match="p.startsWith('/v03/')||p.startsWith('/media/v03/')||"+compact(paths)+'.includes(p)'
    for key,value in [('/* DIRECTORY */{}',index),('/* PACKETS */[]',packets),('/* CHUNK */0',CHUNK)]:
        template=once(template,key,compact(value))
    require(template.index('if(!await allowed(request,env))') < template.index(
            "return await stage(request,url,env.SCANS)" if stage else GUARD),'Require Access before routing')
    handler=once(template,EXPORT,'return {')
    return f"""// Begin mounted Calov Volume III
const volumeThree=(()=>{{
{handler}
}})();
export default {{
  async fetch(request,bindings) {{
    const p=new URL(request.url).pathname;
    if({match})return volumeThree.fetch(request,bindings);
    return earlierVolumes.fetch(request,bindings);
  }}
}};
// End mounted Calov Volume III
const earlierVolumes = {{"""


def add_third(args,out):
    require(args.site and args.first_site and args.second_site and args.first_data_prefix and
            not args.previous and not args.inventory, 'Supply all three built sites and the live Volume I prefix')
    site=args.site.resolve()
    index,chunks=verify_site(site,commit='22bbdbc5c37bc35fce687d6679db68ceb6ab2670',count=1294)
    require(b'/v03/' in (args.first_site/'index.html').read_bytes(),'Missing Volume III link')
    chunks=add_navigation(args.first_site.resolve(),index,chunks,args.first_data_prefix)
    chunks=third_navigation(args.second_site.resolve(),index,chunks)
    packets=[[sha256(c).hexdigest(),len(c)] for c in chunks]
    require(len(packets)<=999,'Volume III packet limit')
    for stage,name in [(True,'stage-update'),(False,'read-only')]:
        (out/f'{name}.fragment').write_text(mount_third(index,packets,stage),encoding='utf-8')
    for n,c in enumerate(chunks,1):
        payload=f'{n:03d}:'.encode()+b64encode(c)
        require(len(payload)<=300000,'Packet too large')
        (out/f'{n:03d}.txt').write_bytes(payload)
    print(f'Volume III · {len(index)} assets · {len(packets)} reader packets')


def generate(args):
    out = args.out.resolve()
    require(not out.is_relative_to(ROOT) and not args.out.is_symlink(),'Keep private output outside the checkout')
    out.mkdir(parents=True,mode=0o700,exist_ok=True)
    require(not any(out.iterdir()),'Use an empty private output directory')
    out.chmod(0o700)
    if args.volume==3:
        return add_third(args,out)
    index, chunks = verify_site(args.site.resolve()) if args.site else ({},[])
    base=None
    if args.previous:
        require(not args.previous.resolve().is_relative_to(ROOT),'Keep previous deployment outside checkout')
        previous = args.previous.read_text(encoding='utf-8')
        base = baseline(previous)
    if args.first_site:
        require(args.site, 'A reader build is required for the volume menu')
        chunks = add_navigation(args.first_site.resolve(),index,chunks,first_prefix(base,args.first_data_prefix))
    packets = [[sha256(c).hexdigest(),len(c)] for c in chunks]
    for stage in ([True,False] if args.site else [True]):
        name = 'stage-update' if stage else 'read-only'
        tail=next((p[len('/first'):] for p in index if p.startswith('/first/data/')),None)
        block = mount(volume_service(args.inventory,index,packets,stage),stage,bool(args.first_site),tail)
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
    cli.add_argument('--volume',type=int,choices=[2,3],default=2)
    cli.add_argument('--second-site',type=Path,help='Verified Volume II navigation build')
    src = cli.add_mutually_exclusive_group(required=True)
    src.add_argument('--site',type=Path,help='Private site of the volume being added')
    src.add_argument('--scans-only',action='store_true',help='Only enable the temporary image transfer')
    cli.add_argument('--first-site',type=Path,help='Mount linked Volume I navigation over the original Review 2 data')
    cli.add_argument('--first-data-prefix',help='20 hex characters in the deployed Volume I data path. Detected with --previous.')
    cli.add_argument('--out',type=Path,required=True)
    cli.add_argument('--inventory',type=Path,help='Pinned Git tree with file sizes if JPEGs are absent')
    cli.add_argument('--previous',type=Path,help='Trusted running dashboard read-only.mjs. Without this file produce fragments only.')
    os.umask(0o077)
    generate(cli.parse_args())
