"""Package the reading release and its independently protected editorial tools."""
import argparse
import base64
import gzip
import hashlib
import json
import os
from pathlib import Path
import re

from dashboard import HERE, require, assets
from editor_bundle import bundle
import series

ROOT=HERE.parent
DEFAULT=ROOT/'build-private/reading'
CHUNK=4500000

def generate(root,out):
    require(not out.is_symlink() and not out.resolve().is_relative_to(ROOT),'Keep packets outside the checkout')
    out.mkdir(parents=True,exist_ok=True,mode=0o700)
    require(not any(out.iterdir()),'Choose an empty private destination')
    out.chmod(0o700)
    release=json.loads((root/'release.json').read_bytes())
    catalog=json.loads((root/'internal/catalog.json').read_bytes())
    directory={}
    volumes=[]
    content=bytearray()
    for rec,cat in zip(release['volumes'],catalog,strict=True):
        n=rec['volume']
        prefix='' if n==1 else f'/v{n:02}'
        base=prefix+'/data/'+rec['revision'][:20]+'/'
        require(n==cat['volume'] and base==cat['base'] and re.fullmatch(r'[a-f0-9]{64}',rec['revision']),
                'Invalid volume path')
        volumes.append(dict(volume=n,leaves=rec['leaves'],revision=rec['revision'],chunkSize=cat['chunkSize'],base=base))
        site=root/f'v{n:02}/site'
        manifest=json.loads((site/'manifest.json').read_bytes())
        index,chunks=assets(site)
        require(set(index)=={'/manifest.json'}|{'/'+x for x in manifest['sha256']} and len(index)==rec['assets'],
                'Reader inventory changed')
        for k,h in manifest['sha256'].items():
            require(hashlib.sha256((site/k).read_bytes()).hexdigest()==h,'Changed reader page '+k)
        for path,(start,size) in index.items():
            directory[prefix+path]=[start+len(content),size]
        content.extend(b''.join(chunks))
    def append(path,file):
        require(not file.is_symlink() and path not in directory,'Unexpected input')
        blob=gzip.compress(file.read_bytes(),compresslevel=7,mtime=0)
        directory[path]=[len(content),len(blob)]
        content.extend(blob)
    for view in ('','text/','team/'):
        for name in ('index.html','app.js','style.css'):
            key='editor/'+view+name
            append('/'+key,ROOT/key)
    append('/editor/corrections.js',ROOT/'reader/corrections.js')
    for name in ('queue','catalog'):
        append('/editor/'+name+'.json',root/'internal'/(name+'.json'))
    for name in ('edition','evidence'):
        append('@'+name,root/'internal'/(name+'.json'))
    blocks=[content[i:i+CHUNK] for i in range(0,len(content),CHUNK)]
    checks=[[hashlib.sha256(b).hexdigest(),len(b)] for b in blocks]
    require(len(blocks)<1000,'Too many packets')
    for i,b in enumerate(blocks,1):
        (out/f'{i:03}.txt').write_bytes(f'{i:03}:'.encode()+base64.b64encode(b))
    stage=series.fragment(directory,checks,True).replace('previousCalov','beforeTransfer').replace(
        'seriesReader','transferReader').replace('CALOV SERIES','CALOV TRANSFER')
    # Avoid making the browser lay out millions of characters in an editable field.
    stage=stage.replace('3300000','6100000').replace('box.oninput=()=>',"""let payload='';
box.onpaste=e=>{
  const value=e.clipboardData.getData('text/plain').trim();
  if(!/^[0-9]{3}:/.test(value)||value.length>6100000)return;
  e.preventDefault();payload=value;
  box.value='Packet '+value.slice(0,3)+' · '+value.length+' characters';
  out.textContent='Ready '+value.slice(0,3)+' ('+value.length+' characters)';
};
box.oninput=()=>""").replace("out.textContent='Ready '+box.value","payload='';out.textContent='Ready '+box.value")
    stage=stage.replace('const text=box.value.trim()', 'const text=payload||box.value.trim()').replace("box.value='';","payload='';box.value='';")
    (out/'stage.fragment').write_text(stage,encoding='utf8')
    src=(HERE/'dashboard.mjs').read_text(encoding='utf8').split('// BEGIN LIMITED STAGING')[0]
    src=src[src.index('const directory = '):]
    src=src.replace("const mime = ", """const mime = path.endsWith('.js')?'application/javascript':path.endsWith('.css')?'text/css':
    """)
    src=src.replace('  if(head)return',"""  if(path.endsWith('.html')&&!path.startsWith('/editor/'))delete headers['X-Robots-Tag'];
  if(head)return""")
    src=src.replace('  if(head)return',"""  if(path.startsWith('/editor/')){
    headers['Content-Security-Policy']="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";
    headers['X-Frame-Options']='DENY';
    headers['Referrer-Policy']='strict-origin';
  }
  if(head)return""")
    for k,v in [('/* DIRECTORY */{}',directory),('/* PACKETS */[]',checks),('/* CHUNK */0',CHUNK)]:
        require(src.count(k)==1,'Review template')
        src=src.replace(k,series.encode(v))
    guard=(ROOT/'reader/corrections.js').read_text(encoding='utf8')
    require(guard.count('globalThis.CalovCorrections =')==1,'Review corrections module')
    src+='\nlet CalovCorrections;\n'+guard.replace('globalThis.CalovCorrections =','CalovCorrections =')
    src+='\n'+(HERE/'readings.js').read_text(encoding='utf8').split("if(typeof module")[0]
    release_id=hashlib.sha256(series.encode(volumes).encode()).hexdigest()
    src+=bundle(volumes,release_id)
    final='// BEGIN CALOV EDITION\nconst calovReading=(()=>{\n'+src+'''
return serve;
})();
export default {fetch:calovReading};
// END CALOV EDITION
const previousCalov = {'''
    require('/stage' not in final and '/_import' not in final and 'bucket.put(' in final,'Review edition routes')
    (out/'edition.fragment').write_text(final,encoding='utf8')
    print(len(directory),'paths,',len(checks),'packets, release',release_id)


if __name__=='__main__':
    os.umask(0o077)
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--root',type=Path,default=DEFAULT)
    cli.add_argument('--out',type=Path,required=True)
    args=cli.parse_args()
    generate(args.root.resolve(),args.out)
