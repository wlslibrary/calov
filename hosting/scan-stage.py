"""Add a temporary, gated, fixed-source import page to a private review bundle."""
from pathlib import Path
import argparse
import os
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from dashboard import require, importer

FORM = """<!doctype html><html lang="en"><meta charset="utf-8"><title>Calov · Image transfer</title>
<style>body{max-width:42rem;margin:9vh auto;padding:1rem;color:#002140;font:1rem/1.55 system-ui}
button,input{padding:.6rem}button{color:white;background:#002140;border:none;margin:.5rem}progress{width:100%}</style>
<h1>Calov · Volume I</h1><p>Copy the 1,346 original JPEGs from the pinned GitHub deposit into private R2 storage. Verify existing copies against METS. Leave the original files in place.</p>
<label>First image <input id="first" type="number" min="1" max="1346" step="1" value="1"></label>
<button id="begin">Import and verify</button><button id="stop" disabled>Pause</button>
<progress value="0" max="1346" aria-label="Verified"></progress><p role="status">Ready</p>
<script>
const first=document.getElementById('first'),begin=document.getElementById('begin'),stopper=document.getElementById('stop');
const statusLine=document.querySelector('p[role]'),meter=document.querySelector('progress');
let pause=false;
stopper.onclick=()=>{pause=true};
begin.onclick=async()=>{
 if(!first.checkValidity()||!first.value)return;
 let n=Number(first.value),total=0;
 pause=false;begin.disabled=first.disabled=true;stopper.disabled=false;
 while(n<=1346&&!pause){
  const batch=n;
  statusLine.textContent=total+' verified this run. Checking '+batch+' through '+Math.min(batch+14,1346)+'.';
  const tasks=[];
  for(let k=0;k<3&&n<=1346;k++,n+=5){
   const start=n,limit=Math.min(5,1347-start);
   tasks.push((async()=>{
    const r=await fetch('/_import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({start,limit}),redirect:'error'});
    if(!r.ok)throw Error('Server '+r.status+' in group beginning '+start);
    const receipt=await r.json();
    if(receipt.start!==start||receipt.verified!==limit)throw Error('Check receipt for '+start);
    return limit;
   })());
  }
  const results=await Promise.allSettled(tasks);
  const failed=results.find(t=>t.status==='rejected');
  if(failed){statusLine.textContent=failed.reason.message+'. Resume at '+batch+'.';n=batch;break}
  total+=results.reduce((a,b)=>a+b.value,0);meter.value=Math.min(n-1,1346);
  statusLine.textContent=total+' verified this run through image '+meter.value+'. '+(n>1346?'Complete.':'');
 }
 first.value=n>1346?1:n;begin.disabled=first.disabled=false;stopper.disabled=true;
};
</script></html>"""

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--importer',type=Path,required=True)
    p.add_argument('--bundle',type=Path,required=True)
    args=p.parse_args()
    os.umask(0o077)
    source=args.bundle.read_text()
    require(source.count(importer(args.importer))==1 and '/stage' not in source,'Use matching read-only.mjs')
    require('claims.email.toLowerCase() === env.REVIEW_EMAIL.toLowerCase()' in source,'Require exact review identity')
    post='async function readBatch('+args.importer.read_text().split('async function readBatch(')[1]
    post=post.replace('export async function importScans','async function importScans').replace('{fatal:true}','{fatal:true,ignoreBOM:false}')
    needle="if(!['GET','HEAD'].includes(request.method))"
    require(source.count(needle)==1 and source.index('if(!await allowed(request,env))')<source.index(needle),'Check identity first')
    routing="""if(url.pathname==='/_import'&&request.method==='POST'&&request.headers.get('origin')===url.origin)return await importScans(request,env);
      if(url.pathname==='/_import'&&request.method==='GET')return protect(new Response(transfer,{headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}}));
      """
    with args.bundle.with_name('import-only.mjs').open('x') as f:
        f.write(source.replace(needle,routing+needle)+'\n'+post+'\nconst transfer=`'+FORM+'`;\n')
