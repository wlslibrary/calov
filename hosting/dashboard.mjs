// Bundled by dashboard.py. Inputs are pinned at build time. The SCANS binding
// is private and no bucket key is accepted directly from the browser.
const settings = /* SETTINGS */{};
const directory = /* DIRECTORY */{};
const packets = /* PACKETS */[];
const chunk = /* CHUNK */0;
const objectKey = id => 'calov/site/sha256/'+packets[id][0];

async function asset(path,head,bucket) {
  if(path==='/') path='/index.html';
  if(!Object.hasOwn(directory,path))return empty(404);
  const [start,size]=directory[path];
  const mime = path.endsWith('.json')?'application/json':
    path.endsWith('.xml')?'application/xml':'text/html';
  const headers={'Content-Type':mime+'; charset=utf-8','Content-Encoding':'gzip',
    'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow, noarchive',
    'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
  if(head)return new Response(null,{headers,encodeBody:'manual'});
  let pos=start;
  async function segment(){
    const i=Math.floor(pos/chunk);
    const offset=pos%chunk,length=Math.min(chunk-offset,start+size-pos);
    const part=await bucket.get(objectKey(i),{range:{offset,length}});
    if(!part || part.size!==packets[i][1])throw Error('Unstaged object');
    pos+=length;
    return part.body;
  }
  const first=await segment();
  if(pos===start+size)return new Response(first,{headers,encodeBody:'manual'});
  // No inflation or re-compression in the Worker. Keep one R2 stream open at a time.
  let reader=first.getReader();
  const body=new ReadableStream({
    async pull(controller){
      for(;;){
        const {done,value}=await reader.read();
        if(!done){controller.enqueue(value);return}
        if(pos===start+size){controller.close();return}
        reader=(await segment()).getReader();
      }
    },
    cancel(reason){return reader.cancel(reason)}
  });
  return new Response(body,{headers,encodeBody:'manual'});
}

// BEGIN LIMITED STAGING
const form = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Calov · Private import</title>
<style>body{max-width:48rem;margin:8vh auto;padding:1rem;color:#002140;font:1rem/1.5 system-ui}textarea{display:block;width:100%;height:10rem;margin:.5rem 0;overflow:auto}button{background:#002140;color:white;padding:.8rem 2rem;border:none;border-radius:4px}output{padding:1rem}</style>
<h1>Calov · Private import</h1><p>${packets.length} signed-in review packets. Only the exact files for this build can be stored.</p>
<label for="packet">Packet</label>
<textarea id="packet" spellcheck="false" autocomplete="off" maxlength="300000"></textarea>
<button id="store">Store</button><output id="message" role="status">Ready</output>
<script>
const box=document.getElementById('packet'),button=document.getElementById('store'),out=document.getElementById('message');
box.oninput=()=>{out.textContent='Ready '+box.value.slice(0,3)+' ('+box.value.length+' characters)'};
button.onclick=async()=>{
  button.disabled=box.disabled=true;
  out.textContent='Checking…';
  try{
    const text=box.value.trim(),id=text.slice(0,3);
    if(!/^[0-9]{3}:/.test(text))throw Error('Check packet format');
    const src=atob(text.slice(4)),body=new Uint8Array(src.length);
    for(let i=0;i<src.length;i++)body[i]=src.charCodeAt(i);
    const r=await fetch('/stage/'+id,{method:'POST',body,headers:{'Content-Type':'application/octet-stream'},redirect:'error'});
    if(!r.ok)throw Error('Rejected '+r.status);
    const receipt=await r.text();
    if(receipt!=='Stored '+Number(id))throw Error('Receipt missing');
    box.value='';
    out.textContent=receipt;
  }catch(e){out.textContent=e.message}
  button.disabled=box.disabled=false;
};
</script></html>`;

async function stage(request,url,bucket) {
  if(url.search)return empty(404);
  if(url.pathname==='/stage'&&request.method==='GET')return protect(new Response(form,{
    headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':
      "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}
  }));
  const m=/^\/stage\/(\d{3})$/.exec(url.pathname);
  if(!m || request.method!=='POST')return empty(404);
  if(request.headers.get('Origin')!==url.origin ||
     request.headers.get('Content-Type')!=='application/octet-stream')return empty(403);
  const n=Number(m[1])-1;
  if(!packets[n]||!request.body)return empty(404);
  const [expected,size]=packets[n];
  const input=request.body.getReader(),bytes=new Uint8Array(Number(size));
  let length=0;
  for(;;){
    const {value,done}=await input.read();
    if(done)break;
    if(length+value.byteLength>size){await input.cancel();return empty(413)}
    bytes.set(value,length);
    length+=value.byteLength;
  }
  if(length!==size)return empty(400);
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  const hex=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  if(hex!==expected)return empty(422);
  // Retries for the same packet can only write the same content.
  const obj=await bucket.put(objectKey(n),bytes,{sha256:digest});
  if(!obj||obj.size!==size)return empty(503);
  return protect(new Response('Stored '+(n+1)));
}
// END LIMITED STAGING

export default {
  async fetch(request,bindings){
    const env={...settings,MEDIA_RELEASE:RELEASE,SCANS:bindings.SCANS};
    const url=new URL(request.url);
    if(url.protocol!=='https:'||url.host!==env.REVIEW_HOST)return empty(403);
    try { if(!await allowed(request,env))return empty(403) } catch { return empty(403) }
    try {
      // BEGIN LIMITED STAGING
      if(url.pathname==='/stage'||url.pathname.startsWith('/stage/'))return await stage(request,url,env.SCANS);
      // END LIMITED STAGING
      if(!['GET','HEAD'].includes(request.method))return empty(405);
      const head=request.method==='HEAD';
      if(!url.pathname.startsWith('/media/'))return await asset(url.pathname,head,env.SCANS);
      const m=/^\/media\/v01\/(\d{4})\/(full\.jpg|reading\.webp|thumb\.webp)$/.exec(url.pathname);
      if(!m||Number(m[1])<1||Number(m[1])>1346)return empty(404);
      const key='calov/'+RELEASE+'/v01/'+m[1]+'/'+m[2];
      if(!head&&m[2]==='full.jpg')await ensureScan(Number(m[1]),env);
      const item=head?await env.SCANS.head(key):await env.SCANS.get(key);
      if(!item&&!head&&m[2]==='reading.webp'){
        return protect(new Response(null,{status:307,headers:{Location:'/media/v01/'+m[1]+'/full.jpg'}}));
      }
      if(!item)return empty(404);
      return protect(new Response(head?null:item.body,{headers:{
        'Content-Type':types[m[2]],'Content-Length':String(item.size),ETag:item.httpEtag
      }}));
    } catch(err) { return empty(err instanceof ScanError?err.status:503) }
  }
};
