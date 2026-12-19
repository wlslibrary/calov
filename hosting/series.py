"""Prepare one private, atomic series update on the existing dashboard Worker."""
import argparse
from base64 import b64encode
from hashlib import sha256
import json
import os
from pathlib import Path

from dashboard import HERE, assets, require

CHUNK = 2400000
DEFAULT = HERE.parent/'build-private'/'review-3'


def encode(obj):
    return json.dumps(obj,separators=(',',':'))


def pack(root):
    release=json.loads((root/'release.json').read_bytes())
    all_assets={}
    content=bytearray()
    for n,r in enumerate(release['volumes'],1):
        site=root/f'v{n:02}'/'site'
        raw=(site/'manifest.json').read_bytes()
        m=json.loads(raw)
        require(n==r['number'] and m['revision']==r['revision'] and
                r['snapshot']==m['snapshot'] and m['reader']==release['reader'] and
                len(m['sha256'])+1==r['assets'],'Check release')
        index,parts=assets(site)
        require(set(index)=={'/manifest.json'}|{'/'+key for key in m['sha256']},'Check files')
        for key,h in m['sha256'].items():
            require(sha256((site/key).read_bytes()).hexdigest()==h,'Asset changed '+key)
        for key,h in m['inputs'].items():
            file=HERE.parent/key
            require(file.resolve().is_relative_to(HERE.parent) and sha256(file.read_bytes()).hexdigest()==h,
                    'Rebuild after input change '+key)
        prefix='' if n==1 else f'/v{n:02}'
        for path,(start,length) in index.items():
            all_assets[prefix+path]=[len(content)+start,length]
        content.extend(b''.join(parts))
    packets=[content[i:i+CHUNK] for i in range(0,len(content),CHUNK)]
    require(0<len(packets)<=999,'Excess packets')
    return all_assets,packets


def fragment(index,checks,staging):
    src=(HERE/'dashboard.mjs').read_text(encoding='utf8').split('export default {')[0]
    src=src[src.index('const directory = '):]
    if staging:
        src=src.split('async function asset(')[0]+src[src.index('// BEGIN LIMITED STAGING'):]
        src=src.replace('maxlength="300000"','maxlength="3300000" wrap="off"')
        serve="""if(url.pathname!=='/stage'&&!url.pathname.startsWith('/stage/'))
      return previousCalov.fetch(request,bindings);"""
        dispatch='return await stage(request,url,bindings.SCANS);'
    else:
        src=src.split('// BEGIN LIMITED STAGING')[0]
        serve=r"""let path=url.pathname;
    const redirect=/^\/v\d\d$/.test(path)&&Object.hasOwn(directory,path+'/index.html');
    if(path.endsWith('/'))path+='index.html';
    if(!redirect&&!Object.hasOwn(directory,path))return previousCalov.fetch(request,bindings);"""
        dispatch="""if(!['GET','HEAD'].includes(request.method))return empty(405);
      if(redirect)return protect(new Response(null,{status:307,headers:{Location:path+'/'}}));
      return await asset(path,request.method==='HEAD',bindings.SCANS);"""
    for marker,value in [('/* DIRECTORY */{}',{} if staging else index),
                         ('/* PACKETS */[]',checks),('/* CHUNK */0',CHUNK)]:
        require(src.count(marker)==1,'Template changed')
        src=src.replace(marker,encode(value))
    bundle='''// BEGIN CALOV SERIES
const seriesReader=(()=>{
'''+src+'''
  return async function(request,bindings){
    const url=new URL(request.url);
    '''+serve+'''
    if(url.protocol!=='https:'||url.host!==settings.REVIEW_HOST)return empty(403);
    try { if(!await allowed(request,settings))return empty(403) } catch { return empty(403) }
    try {
      '''+dispatch+'''
    } catch {return empty(503)}
  };
})();
export default {fetch:seriesReader};
// END CALOV SERIES
const previousCalov = {'''
    require(staging or ('/stage' not in bundle and '.put(' not in bundle),'Unexpected write route')
    return bundle


def generate(root,out):
    require(not out.is_symlink() and not out.resolve().is_relative_to(HERE.parent),'Keep packets outside Git')
    out.mkdir(mode=0o700,parents=True,exist_ok=True)
    require(not any(out.iterdir()),'Use an empty output directory')
    out.chmod(0o700)
    index,parts=pack(root.resolve())
    checks=[[sha256(b).hexdigest(),len(b)] for b in parts]
    for i,b in enumerate(parts,1):
        packet=f'{i:03d}:'.encode()+b64encode(b)
        require(len(packet)<=3300000,'Check transfer form')
        (out/f'{i:03d}.txt').write_bytes(packet)
    for name,staging in [('stage',True),('read-only',False)]:
        (out/(name+'.fragment')).write_text(fragment(index,checks,staging),encoding='utf8')
    print(len(index),'assets in',len(parts),'packets')


if __name__=='__main__':
    os.umask(0o077)
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--root',type=Path,default=DEFAULT)
    cli.add_argument('--out',type=Path,required=True)
    args=cli.parse_args()
    generate(args.root,args.out)
