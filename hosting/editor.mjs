// Included by edition.py in the trusted media Worker's lexical scope.
// Reuse its validated Access identity. A future reader list cannot authorize editors.
const volumes=/* VOLUMES */[];
const editionKey='calov/reading/active/'+/* BUILD */'';
const decisionsKey='calov/editor/decisions-v1.json';
const jsonResponse=(x,status=200)=>protect(Response.json(x,{status}));
const problem=(status,error)=>jsonResponse({error},status);

async function unpack(bucket,path){
  const r=await asset(path,false,bucket);
  if(!r.ok)throw Error('Missing release data');
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip')));
}
async function bodyJSON(request,limit){
  if(!request.body)throw Error();
  const reader=request.body.getReader(),parts=[];
  let bytes=0;
  for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    if((bytes+=value.byteLength)>limit){await reader.cancel();throw Error()}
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
async function earlierDecision(bucket,url){
  const id=url.searchParams.get('case'),key=url.searchParams.get('before');
  if(!id||!/^[a-f0-9]{64}$/.test(key))return empty(400);
  const {value}=await prior(bucket,'calov/editor/decisions/'+key+'.json');
  if(!value||value.id!==id)return empty(404);
  return jsonResponse({item:value.item});
}
async function decisions(bucket,input,actor){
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
  const next={status,note,fingerprint,updated:new Date().toISOString(),actor};
  if(Object.hasOwn(items,id)){
    const previous=JSON.stringify({id,item:items[id]});
    next.prior=await readingDigest(previous);
    await bucket.put('calov/editor/decisions/'+next.prior+'.json',previous,condition(''));
  }
  items[id]=next;
  const obj=await revise(bucket,decisionsKey,etag,{items});
  return obj?jsonResponse({version:obj.etag,items}):problem(409,'Another editor saved first. Reload and compare.');
}
async function live(bucket){
  const result=await prior(bucket,editionKey);
  if(!result.value)result.value=await (await unpack(bucket,'@edition')).json();
  return result;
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
  const custom=url.host===customCalovHost&&/^[a-f0-9]{64}$/.test(bindings.CALOV_CUSTOM_AUD);
  if(url.protocol!=='https:'||(!custom&&url.host!==settings.REVIEW_HOST))return empty(403);
  const editor=path==='/editor'||path.startsWith('/editor/');
  let actor='';
  if(editor){
    try{actor=await editorIdentity(request,custom?bindings.CALOV_CUSTOM_AUD:settings.ACCESS_AUD)}
    catch{return empty(403)}
    if(!actor)return empty(403);
  }
  try {
    const role=editor?await roleFor(bucket,actor):null;
    if(editor&&!role)return empty(403);
    const account={role,email:actor};
    const adminOnly=path==='/editor/team'||path.startsWith('/editor/team/')||
      path==='/editor/review'||path==='/editor/setup'||path.startsWith('/editor/setup/');
    if(adminOnly&&role!=='admin')return empty(403);
    if(path==='/editor/publish'&&role==='editor')return empty(403);
    if(path==='/editor/submit'&&role!=='editor')return empty(403);
    if(path==='/editor/setup'||path==='/editor/setup/return'){
      if(!['GET','POST'].includes(request.method))return empty(405);
      return await connection(request,url,bindings,actor);
    }
    if(request.method==='POST'){
      if(!editor||!['/editor/decisions','/editor/draft','/editor/publish','/editor/team','/editor/submit','/editor/review'].includes(path))return empty(405);
      if(request.headers.get('Origin')!==url.origin||request.headers.get('X-Calov-Editor')!=='1'||
         request.headers.get('Content-Type')!=='application/json'||url.search)return empty(403);
      const expected=request.headers.get('X-Calov-Account');
      if(expected!==null&&expected!==actor)return empty(403);
      let input;
      try{input=await bodyJSON(request,path==='/editor/draft'?910000:18000)}catch{return empty(400)}
      if(!input||typeof input!=='object'||Array.isArray(input))return empty(400);
      if(path==='/editor/team')return await team(bucket,actor,input);
      if(path==='/editor/review')return await reviewDraft(bindings,actor,input);
      if(path==='/editor/submit')return await withAccount(await submitDraft(bindings,actor,input),account);
      if(path==='/editor/decisions')return await withAccount(await decisions(bucket,input,actor),account);
      if(path==='/editor/draft')return await withAccount(await drafts(bindings,actor,input),account);
      return await publish(bindings,actor,input);
    }
    if(!['GET','HEAD'].includes(request.method))return empty(405);
    const head=request.method==='HEAD';
    if(!editor){
      if(path.startsWith('/media/'))return await publicScan(bucket,path,head);
      if(path==='/edition.json'){
        const response=jsonResponse((await live(bucket)).value);
        return head?new Response(null,{headers:response.headers}):response;
      }
      if(!publishedPath(path))return empty(404);
    }
    if(path==='/editor/team')return await team(bucket,actor);
    if(path==='/editor/decisions'&&url.search)return await earlierDecision(bucket,url);
    if(path==='/editor/decisions')return await withAccount(await decisions(bucket,null),account);
    if(path==='/editor/draft')return await withAccount(await drafts(bindings,actor),account);
    if(path==='/editor/audit')return await audit(bucket,url,role==='admin'?null:actor);
    if(!path.endsWith('/')&&Object.hasOwn(directory,path+'/index.html'))
      return protect(new Response(null,{status:307,headers:{Location:path+'/'+url.search}}));
    if(path.endsWith('/'))path+='index.html';
    if(editor&&Object.hasOwn(inlineEditor,path)){
      const headers={'Content-Type':(path.endsWith('.js')?'application/javascript':path.endsWith('.css')?'text/css':'text/html')+'; charset=utf-8',
        'Content-Encoding':'gzip','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow, noarchive',
        'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin','X-Frame-Options':'DENY',
        'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"};
      const bytes=head?null:Uint8Array.from(atob(inlineEditor[path]),c=>c.charCodeAt(0));
      return new Response(bytes,{headers,encodeBody:'manual'});
    }
    if(!Object.hasOwn(directory,path))return empty(404);
    const fallback=/^\/(?:v(\d\d)\/)?read\/(\d{4})\.html$/.exec(path);
    if(!head&&fallback)return await basic(bucket,path,fallback);
    return await asset(path,head,bucket);
  }catch{
    return problem(503,'Could not complete this request. Check the connection and source availability before retrying.');
  }
}

// The packet directory also contains private files. Only named reader assets
// from the current release can proceed to the directory lookup.
function publishedPath(path){
  if(/^\/v0[23]$/.test(path))return true;
  if(/^\/(?:v0[23]\/)?(?:index\.html|manifest\.json|read\/\d{4}\.html)?$/.test(path))return true;
  return volumes.some(v=>path.startsWith(v.base)&&
    /^(?:(?:authorities|report|part-\d+)\.json|source\.xml|translation\.en\.xml)$/.test(path.slice(v.base.length)));
}

// Only these METS releases are public. No bucket listing or import on a miss.
async function publicScan(bucket,path,head){
  const match=/^\/media\/v0([123])\/(\d{4})\/(full\.jpg|reading\.webp|thumb\.webp)$/.exec(path);
  if(!match)return empty(404);
  const [,n,seq,name]=match;
  const [release,count,ppn]={
    1:['7d6a0abd9f2ed757cc5d97236ee2c4cb6647f519e5c37b3073e5d18e65da5e44',1346,'787615269'],
    2:['1a449111fd4ae32bb931c75736b3fc4678a08293fe1b54dcbb8c4fe7721f438b',726,'787619213'],
    3:['31b425a0b8847235c2d0051e3f17cf54a81b3452c233c2a820c8cc0a8e75f3a1',1294,'787620203']
  }[n];
  if(Number(seq)<1||Number(seq)>count)return empty(404);
  const key='calov/'+release+'/v0'+n+'/'+seq+'/'+name;
  const item=head?await bucket.head(key):await bucket.get(key);
  const link='<https://resolver.sub.uni-goettingen.de/purl?PPN'+ppn+'>; rel="via"; title="SUB Goettingen, 8 TH TH I, 476/39:'+n+'"';
  if(!item&&name==='reading.webp')
    return protect(new Response(null,{status:307,headers:{Location:'/media/v0'+n+'/'+seq+'/full.jpg',Link:link}}));
  if(!item)return empty(404);
  const headers={'Content-Type':name==='full.jpg'?'image/jpeg':'image/webp',
    'Content-Length':String(item.size),Link:link,'X-Content-Type-Options':'nosniff',
    'Referrer-Policy':'no-referrer','Cache-Control':'public, max-age=3600'};
  if(item.httpEtag)headers.ETag=item.httpEtag;
  return new Response(head?null:item.body,{headers});
}
