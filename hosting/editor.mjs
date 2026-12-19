// Included by edition.py in the trusted media Worker's lexical scope.
// Reuse its validated Access identity. A future reader list cannot authorize editors.
const volumes=/* VOLUMES */[];
const editionKey='calov/reading/active/'+/* BUILD */'';
const decisionsKey='calov/editor/decisions-v1.json';
const jsonResponse=(x,status=200)=>protect(Response.json(x,{status}));
const problem=(status,error)=>jsonResponse({error},status);

function isEditor(request){
  // Only called after allowed() verified this same assertion for this issuer, app and host.
  const claims=JSON.parse(utf8.decode(decode(request.headers.get('Cf-Access-Jwt-Assertion').split('.')[1])));
  return !!settings.REVIEW_EMAIL&&claims.email.toLowerCase()===settings.REVIEW_EMAIL.toLowerCase();
}
async function unpack(bucket,path){
  const r=await asset(path,false,bucket);
  if(!r.ok)throw Error('Missing release data');
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip')));
}
async function bodyJSON(request){
  if(!request.body)throw Error();
  const reader=request.body.getReader(),parts=[];
  let bytes=0;
  for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    if((bytes+=value.byteLength)>18000){await reader.cancel();throw Error()}
    parts.push(value);
  }
  return JSON.parse(await new Blob(parts).text());
}
const condition=etag=>({onlyIf:etag?{etagMatches:etag}:{etagDoesNotMatch:'*'}});
async function prior(bucket,key){
  const obj=await bucket.get(key);
  return obj?{etag:obj.etag,value:await obj.json()}:{etag:'',value:null};
}
async function revise(bucket,key,etag,value){
  const bytes=JSON.stringify(value);
  const oldKey='calov/editor/history/'+(await readingDigest(bytes))+'.json';
  // Immutable snapshot saved before the conditional swap. It has no read route.
  await bucket.put(oldKey,bytes,{onlyIf:{etagDoesNotMatch:'*'}});
  return await bucket.put(key,bytes,condition(etag));
}
async function decisions(bucket,input){
  const {etag,value}=await prior(bucket,decisionsKey);
  const items=value?.items||{};
  if(!input)return jsonResponse({version:etag,items});
  if(input.version!==etag)return problem(409,'A newer decision is available. Reload before saving.');
  const {id,status,note,fingerprint}=input;
  if(typeof id!=='string'||typeof note!=='string'||note.length>2000||
     !['open','in-progress','resolved','deferred'].includes(status))
    return problem(400,'Invalid decision or note length.');
  const evidence=await (await unpack(bucket,'@evidence')).json();
  if(!Object.hasOwn(evidence,id)||evidence[id]!==fingerprint)
    return problem(409,'Evidence changed. Reopen this case.');
  items[id]={status,note,fingerprint,updated:new Date().toISOString()};
  const obj=await revise(bucket,decisionsKey,etag,{items});
  return obj?jsonResponse({version:obj.etag,items}):problem(409,'Another editor saved first. Reload and compare.');
}
async function github(){
  const path='editions/calov-systema/corrections.json';
  const headers={'User-Agent':'WLS-Calov-Edition','Cache-Control':'no-cache'};
  const api='https://api.github.com/repos/wlslibrary/calov/contents/'+path+'?ref=main';
  const response=await fetch(api,{redirect:'manual',headers:{...headers,Accept:'application/vnd.github+json'}}).catch(()=>null);
  let bytes;
  if(response?.ok){
    const file=await response.json();
    if(file.type!=='file'||file.encoding!=='base64'||!(file.size<=900000)||!/^[0-9a-f]{40}$/.test(file.sha))throw Error();
    bytes=Uint8Array.from(atob(file.content.replace(/\s/g,'')),c=>c.charCodeAt(0));
    if(bytes.length!==file.size)throw Error();
  }else{
    // Public API limits may be shared by Workers. Check the same fixed file on main,
    // using a fresh cache key for each comparison, including the final publish check.
    if(response&&![403,429].includes(response.status)&&response.status<500)throw Error('GitHub unavailable');
    const raw='https://raw.githubusercontent.com/wlslibrary/calov/refs/heads/main/'+path;
    const res=await fetch(raw+'?check='+crypto.randomUUID(),{redirect:'manual',headers});
    if(!res.ok||Number(res.headers.get('Content-Length'))>900000)throw Error('GitHub unavailable');
    bytes=new Uint8Array(await res.arrayBuffer());
  }
  if(bytes.length>900000)throw Error();
  const text=utf8.decode(bytes);
  return {version:await readingDigest(text),source:JSON.parse(text)};
}
async function live(bucket){
  const result=await prior(bucket,editionKey);
  if(!result.value)result.value=await (await unpack(bucket,'@edition')).json();
  return result;
}
async function publish(bucket,input){
  const current=await live(bucket);
  if(current.value.version!==input.version)return problem(409,'Reader changed. Review it again.');
  const remote=await github();
  if(remote.version!==input.github)return problem(409,'GitHub changed. Review the differences again.');
  let next;
  try{
    next=await compileReadings(remote.source,volumes,async path=>(await unpack(bucket,path)).json(),current.value);
  }catch(e){return problem(422,'Rebuild stopped. '+e.message)}
  if(next.version===current.value.version)return jsonResponse(current.value);
  next.github=remote.version;
  const saved=await revise(bucket,editionKey,current.etag,next);
  return saved?jsonResponse(next):problem(409,'Reader changed during the rebuild. Review it again.');
}
async function basic(bucket,path,match){
  const n=Number(match[1]||1),seq=Number(match[2]);
  const doc=(await live(bucket)).value;
  const rows=doc.compiled.filter(x=>x.block.volume===n&&x.block.seq===seq);
  if(!rows.length)return asset(path,false,bucket);
  let html=await (await unpack(bucket,path)).text();
  const esc=t=>t.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#x27;");
  for(const {block:b,translation:t,baseLatin,baseEnglish} of rows){
    if(b.role==='fw')continue;
    const tag='<p id="'+b.id+'" lang="la">'+(b.role==='note'?'Margin · ':'');
    const middle='</p><details><summary>English</summary><p>';
    const old=tag+esc(baseLatin)+middle+esc(baseEnglish)+'</p>';
    if(!html.includes(old))throw Error('Source mismatch');
    html=html.replace(old,()=>tag+esc(b.text)+middle+esc(t.text)+'</p>');
  }
  return protect(new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8'}}));
}
async function serve(request,bindings){
  const url=new URL(request.url),bucket=bindings.SCANS;
  let path=url.pathname;
  if(url.protocol!=='https:'||url.host!==settings.REVIEW_HOST)return empty(403);
  if(path.startsWith('/media/'))return previousCalov.fetch(request,bindings);
  try{if(!await allowed(request,settings))return empty(403)}catch{return empty(403)}
  try {
    const editor=path==='/editor'||path.startsWith('/editor/');
    if(editor&&!isEditor(request))return empty(403);
    if(request.method==='POST'){
      if(!editor||!['/editor/decisions','/editor/publish'].includes(path))return empty(405);
      if(request.headers.get('Origin')!==url.origin||request.headers.get('X-Calov-Editor')!=='1'||
         request.headers.get('Content-Type')!=='application/json'||url.search)return empty(403);
      let input;
      try{input=await bodyJSON(request)}catch{return empty(400)}
      if(!input||typeof input!=='object'||Array.isArray(input))return empty(400);
      if(path==='/editor/decisions')return await decisions(bucket,input);
      return await publish(bucket,input);
    }
    if(!['GET','HEAD'].includes(request.method))return empty(405);
    const head=request.method==='HEAD';
    if(path==='/editor/decisions')return await decisions(bucket,null);
    if(path==='/editor/github')return jsonResponse(await github());
    if(path==='/edition.json')return jsonResponse((await live(bucket)).value);
    if(!path.endsWith('/')&&Object.hasOwn(directory,path+'/index.html'))
      return protect(new Response(null,{status:307,headers:{Location:path+'/'+url.search}}));
    if(path.endsWith('/'))path+='index.html';
    if(!Object.hasOwn(directory,path))return empty(404);
    const fallback=/^\/(?:v(\d\d)\/)?read\/(\d{4})\.html$/.exec(path);
    if(!head&&fallback)return await basic(bucket,path,fallback);
    return await asset(path,head,bucket);
  }catch{
    return problem(503,'Could not complete this request. Check the connection and source availability before retrying.');
  }
}
