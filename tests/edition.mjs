// Run after hosting/edition.py. Set the second argument to test another build directory.
import {strict as assert} from 'node:assert';
import fs from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
const root=resolve(process.argv[3]||'build-private/reading'),dir=resolve(process.argv[2]);
const email='approved@example.org',aud='0'.repeat(64),sha=b=>createHash('sha256').update(b).digest('hex');
const read=file=>fs.readFileSync(file,'utf8');
const auth=read(new URL('../hosting/worker.mjs',import.meta.url)).split('export default {')[0];
const base=auth+`
const settings={ACCESS_TEAM:'fixture',ACCESS_AUD:'${aud}',REVIEW_EMAIL:'${email}',REVIEW_HOST:'example.org'};
export default {
 async fetch(request){
   if(!await allowed(request,settings))return empty(403);
   return new URL(request.url).pathname==='/'?new Response('prior reader'):empty(404);
 }
};`;
async function fixture(mode){
 const fragment=read(join(dir,mode+'.fragment'));
 const script=base.replace('export default {',()=>fragment);
 if(mode==='edition')assert(!script.includes('/stage'));
 return (await import('data:text/javascript;base64,'+Buffer.from(script).toString('base64'))).default;
}
const stage=await fixture('stage'),final=await fixture('edition');
  const alg={name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},iss='https://fixture.cloudflareaccess.com';
  const pair=await crypto.subtle.generateKey({...alg,modulusLength:2048,publicExponent:new Uint8Array([1,0,1])},true,['sign','verify']);
  const key={...await crypto.subtle.exportKey('jwk',pair.publicKey),kid:'fixture'};
  const enc=data=>Buffer.from(JSON.stringify(data)).toString('base64url');
  async function sign(address){
    const value=enc({kid:'fixture',alg:'RS256'})+'.'+enc({email:address,iss,aud:[aud],type:'app',exp:Date.now()/1000+100});
    return value+'.'+Buffer.from(await crypto.subtle.sign(alg,pair.privateKey,new TextEncoder().encode(value))).toString('base64url');
  }
  const token=await sign(email),other=await sign('other@example.org');
let contents=read('editions/calov-systema/corrections.json'),remoteOK=true;
const fileId=()=>sha(contents);
let apiStatus=200,rawRequests=new Set();
global.fetch=async (url,opts)=>{
 if(url===iss+'/cdn-cgi/access/certs')return Response.json({keys:[key]});
 assert.equal(opts.redirect,'manual');
 if(url.startsWith('https://raw.githubusercontent.com/')){
   assert.equal(url.split('?')[0],'https://raw.githubusercontent.com/wlslibrary/calov/refs/heads/main/editions/calov-systema/corrections.json');
   assert(!rawRequests.has(url));
   rawRequests.add(url);
   return remoteOK?new Response(contents):new Response('',{status:503});
 }
 assert.equal(url,'https://api.github.com/repos/wlslibrary/calov/contents/editions/calov-systema/corrections.json?ref=main');
 if(!remoteOK)return new Response('',{status:403});
 if(apiStatus!==200)return new Response('',{status:apiStatus});
 return Response.json({type:'file',encoding:'base64',sha:fileId().slice(0,40),size:Buffer.byteLength(contents),
   content:Buffer.from(contents).toString('base64')});
};
const storage=new Map(),origin='https://example.org';
const env={SCANS:{
 async get(k,{range}={}){
   const b=storage.get(k);if(!b)return null;
   return {size:b.length,etag:sha(b),json:async()=>JSON.parse(b),
    body:new Response(range?b.subarray(range.offset,range.offset+range.length):b).body};
 },
 async put(k,b,opts){
   if(opts.sha256){
     assert.equal(k,'calov/site/sha256/'+sha(b));
     assert.equal(Buffer.from(opts.sha256).toString('hex'),sha(b));
   }else{
     assert.match(k,/^calov\/(?:editor\/(?:decisions-v1\.json|history\/[a-f0-9]+\.json)|reading\/active\/[a-f0-9]+)$/);
     const old=storage.get(k),etag=old&&sha(old);
     if(opts.onlyIf.etagMatches!==undefined?opts.onlyIf.etagMatches!==etag:!!old)return null;
   }
   storage.set(k,Buffer.from(b));return {size:b.length,etag:sha(b)};
 }
}};
function request(path,body,user=token,worker=final,site=origin){
 const headers={Origin:site,'Cf-Access-Jwt-Assertion':user,'X-Calov-Editor':'1'};
 if(body)headers['Content-Type']=worker===stage?'application/octet-stream':'application/json';
 return worker.fetch(new Request(origin+path,{method:body?'POST':'GET',body:worker===stage?body:JSON.stringify(body),headers}),env);
}
const get=async path=>{const r=await request(path);assert.equal(r.status,200,path);return r.json()};
const inflate=async p=>{const r=await request(p);assert.equal(r.status,200,p);return gunzipSync(Buffer.from(await r.arrayBuffer()))};
assert.equal(await (await request('/',undefined,token,stage)).text(),'prior reader');
for(const file of fs.readdirSync(dir).filter(x=>x.endsWith('.txt')).sort()){
 const b=Buffer.from(read(join(dir,file)).slice(4),'base64');
 const n=file.slice(0,3);
 const res=await request('/stage/'+n,b,token,stage);
 assert.equal(await res.text(),'Stored '+Number(n));
}
for(const p of ['/stage','/_import','/stage/001','/editor/history','/editor/evidence.json','/data/obsolete/report.json','/anything'])
 assert.equal((await request(p)).status,404,p);
for(const p of ['/', '/v02/','/v03/','/edition.json'])assert.equal((await request(p,undefined,'')).status,403);
for(const p of ['/editor','/editor/','/editor/text/','/editor/catalog.json','/editor/decisions','/editor/publish','/editor/github','/editor/queue.json']){
 for(const user of [other,''])assert.equal((await request(p,undefined,user)).status,403,p);
}
assert.equal((await request('/',undefined,other)).status,200);
assert.equal((await request('/editor/decisions',{},token,final,'https://example.com')).status,403);
for(const p of ['','text/'])for(const file of ['index.html','app.js','style.css']){
 const r=await request('/editor/'+p+file);
 assert.equal(r.status,200);
 assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/);
 assert.ok(r.headers.get('content-type').includes(file.endsWith('.js')?'javascript':file.endsWith('.css')?'css':'html'));
 assert.equal(gunzipSync(Buffer.from(await r.arrayBuffer())).toString(),read('editor/'+p+file));
}
const queue=JSON.parse(await inflate('/editor/queue.json')),catalog=JSON.parse(await inflate('/editor/catalog.json'));
const receipt=JSON.parse(read(join(root,'release.json')));
assert.equal(queue.length,receipt.cases);
assert.equal(catalog.length,receipt.volumes.length);
const {id,fingerprint}=queue[0];
let decision={version:'',id,fingerprint,status:'in-progress',note:'Private test note'};
assert.equal((await request('/editor/decisions',{...decision,fingerprint:'bad'})).status,409);
assert.equal((await request('/editor/decisions',decision)).status,200);
assert.equal((await request('/editor/decisions',decision)).status,409);
assert.equal((await get('/editor/decisions')).items[id].note,decision.note);
console.log('Reader and editor authorization, private queues and conditional writes passed.');
for(const v of receipt.volumes){
 const dir='v'+String(v.volume).padStart(2,'0'),prefix=v.volume===1?'/':'/'+dir+'/';
 const folder=join(root,dir,'site'),m=JSON.parse(read(join(folder,'manifest.json')));
 for(const f of Object.keys(m.sha256).concat('manifest.json')){
   const r=await inflate(prefix+f);
   assert.equal(sha(r),sha(fs.readFileSync(join(folder,f))),f);
 }
 console.log(dir,v.assets,'reader files match');
}
const before=await get('/edition.json');
assert.equal(before.compiled.length,before.source.changes.length);
assert.equal((await get('/editor/github')).version,fileId());
for(apiStatus of [403,429,503])assert.equal((await get('/editor/github')).version,fileId());
for(apiStatus of [301,404])assert.equal((await request('/editor/github')).status,503);
assert.equal(rawRequests.size,3);
apiStatus=200;
const v=catalog[0],pkt=JSON.parse(await inflate(v.base+'part-2.json'));
const b=pkt.items.find(x=>x.id==='cal-v1-x0071-05'),t=pkt.translations.find(x=>x.ids[0]===b.id);
const change={volume:1,leaf:71,passage:b.id,baseLatin:b.text,baseEnglish:t.text,latin:b.text,english:t.text+' Example.'};
const set=delta=>{contents=JSON.stringify({format:1,changes:[{...change,...delta}]})};
const publish=version=>request('/editor/publish',{version,github:fileId()});
set({baseLatin:'stale'});
assert.equal((await publish(before.version)).status,422);
set({});
assert.equal((await request('/editor/publish',{version:before.version,github:'old'})).status,409);
remoteOK=false;
assert.equal((await publish(before.version)).status,503);
remoteOK=true;
assert.equal((await get('/edition.json')).version,before.version);
apiStatus=403;
const result=await publish(before.version);
apiStatus=200;
assert.equal(result.status,200);
const live=await get('/edition.json');
assert.equal(live.compiled[0].translation.text,change.english);
assert(!JSON.stringify(live).includes(decision.note));
assert.equal((await publish(before.version)).status,409);
assert.ok((await (await request('/read/0071.html')).text()).includes('Example.'));
contents=JSON.stringify(before.source);
assert.equal((await publish(live.version)).status,200);
assert.equal((await get('/edition.json')).version,before.version);
console.log('GitHub source check, stale and failed rebuilds, publish and rollback passed.');
