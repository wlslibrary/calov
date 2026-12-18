// Optional module for a private first import. No standalone fetch handler.
// Bundle only the generated copy. Call after the hostname and Access JWT checks.
const SCANS = /* PINNED_SCAN_INVENTORY */[];
const RELEASE = '7d6a0abd9f2ed757cc5d97236ee2c4cb6647f519e5c37b3073e5d18e65da5e44';
const SOURCE = 'https://raw.githubusercontent.com/wlslibrary/calov/505f958f1543d95d68619cf20ab721f8f2fbfb7f/'
  + 'sources/Systema-Locorum-Theologicorum-Vol-1-De-N_3926004/Systema-Locorum-Theologicorum-Vol-1-De-N/';
let waitUntil = 0;

class ScanError extends Error {
  constructor(status,message){
    super(message);
    this.status=status;
  }
}

function verifyStored(object,md5,size) {
  const sum = object?.checksums?.md5;
  const actual = sum && Array.from(new Uint8Array(sum),n=>n.toString(16).padStart(2,'0')).join('');
  if (!object || actual!==md5 || object.size!==size) throw new ScanError(409,'Stored scan conflicts with source');
}

function throttled(response){
  const retry=response.headers.get('retry-after');
  const until=retry && (/^\d+$/.test(retry)?Date.now()+Number(retry)*1000:Date.parse(retry));
  waitUntil=Math.max(Date.now()+60000,Number.isFinite(until)?until:0);
  throw new ScanError(429,'Source throttled');
}

// The authenticated GET route may call this before fetching the corresponding
// full.jpg. HEAD requests should remain read-only and never start an import.
export async function ensureScan(seq,env){
  if(SCANS.length!==1346 || env.MEDIA_RELEASE!==RELEASE || !env.SCANS)
    throw new ScanError(503,'Scan import is disabled');
  if(!Number.isInteger(seq)||seq<1||seq>SCANS.length)throw new ScanError(400,'Invalid scan');
  const [name,md5,size] = SCANS[seq-1];
  const key='calov/'+RELEASE+'/v01/'+String(seq).padStart(4,'0')+'/full.jpg';
  const found=await env.SCANS.head(key);
  if(found){
    verifyStored(found,md5,size);
    return key;
  }
  if(Date.now()<waitUntil)throw new ScanError(429,'Source throttled');
  const src=await fetch(SOURCE+encodeURIComponent(name),{
    method:'GET',redirect:'manual',headers:{Accept:'image/jpeg','Accept-Encoding':'identity'}
  });
  if(src.status!==200 || !src.body || src.headers.get('content-length')!==String(size)
    || !/^image\/jpeg(?:;|$)/i.test(src.headers.get('content-type')||'')
    || !['identity',null].includes(src.headers.get('content-encoding'))){
    await src.body?.cancel();
    if(src.status===429||src.headers.has('retry-after'))throttled(src);
    throw new ScanError(502,'Source unavailable or inconsistent');
  }
  // The source response stream has a known length. R2 validates its checksum
  // before committing bytes. Reject any race with a different upload.
  const result=await env.SCANS.put(key,src.body,{
    md5:Uint8Array.from(String(md5).match(/../g),n=>parseInt(n,16)).buffer,
    onlyIf:new Headers({'If-None-Match':'*'}),
    httpMetadata:{contentType:'image/jpeg'}
  });
  verifyStored(result || await env.SCANS.head(key),md5,size);
  return key;
}

async function readBatch(request){
  if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))throw Error();
  const reader=request.body.getReader();
  const bytes=new Uint8Array(256);
  let count=0;
  while(true){
    const {value,done}=await reader.read();
    if(done)break;
    if(count+value.byteLength>bytes.length){await reader.cancel();throw Error()}
    bytes.set(value,count);
    count+=value.byteLength;
  }
  const spec=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,count)));
  const {start,limit}=spec;
  if(Object.keys(spec).length!==2 || !Number.isInteger(start)||!Number.isInteger(limit)
     || start<1||limit<1||limit>5||start+limit-1>1346)throw Error();
  return {start,limit};
}

export async function importScans(request,env){
  const url=new URL(request.url),origin=request.headers.get('origin');
  const reply=(status,value,headers={})=>Response.json(value,{
    status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex',...headers}
  });
  if(url.protocol!=='https:'||url.host!==env.REVIEW_HOST||(origin!==null&&origin!==url.origin))
    return reply(403,{error:'Forbidden'});
  if(url.pathname!=='/_import'||url.search)return reply(404,{error:'Not found'});
  if(request.method!=='POST')return reply(405,{error:'POST only'},{Allow:'POST'});
  let batch;
  try{batch=await readBatch(request)}
  catch{return reply(400,{error:'Invalid batch'})}
  const {start,limit}=batch;
  for(let i=0;i<limit;i++){
    try{await ensureScan(start+i,env)}
    catch(error){
      const status=error instanceof ScanError?error.status:503;
      const headers=status===429?{'Retry-After':String(Math.max(1,Math.ceil((waitUntil-Date.now())/1000)))}:{};
      return reply(status,{verified:i,failed:start+i,error:status===503?'Import unavailable':error.message},headers);
    }
  }
  return reply(200,{start,verified:limit,next:start+limit<=1346?start+limit:null});
}
