// Run after hosting/edition.py. Set the second argument to test another build directory.
import {strict as assert} from 'node:assert';
import fs from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
const root=resolve(process.argv[3]||'build-private/reading'),dir=resolve(process.argv[2]);
const email='approved@example.org',aud='0'.repeat(64),sha=b=>createHash('sha256').update(b).digest('hex');
const read=file=>fs.readFileSync(file,'utf8');
// Match dashboard.py's production wrapper. Staging remains bound to the
// original administrator while the editor checks each verified team member.
const auth=read(new URL('../hosting/worker.mjs',import.meta.url)).split('export default {')[0]
  .replace('!!claims.email','claims.email.toLowerCase() === env.REVIEW_EMAIL.toLowerCase()');
assert.ok(auth.includes('env.REVIEW_EMAIL.toLowerCase()'));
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
  async function sign(address,claims={}){
    const value=enc({kid:'fixture',alg:'RS256'})+'.'+enc({email:address,iss,aud:[aud],type:'app',exp:Date.now()/1000+600,...claims});
    return value+'.'+Buffer.from(await crypto.subtle.sign(alg,pair.privateKey,new TextEncoder().encode(value))).toString('base64url');
  }
  const token=await sign(email),other=await sign('other@example.org');
let outbound=0;
global.fetch=async url=>{
 if(url===iss+'/cdn-cgi/access/certs')return Response.json({keys:[key]});
 outbound++;
 throw Error('Unexpected outbound request while publishing is disconnected');
};
const storage=new Map(),origin='https://example.org';
const env={SCANS:{
 async head(k){
   const b=storage.get(k);
   return b?{size:b.length,etag:sha(b)}:null;
 },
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
     assert.match(k,/^calov\/(?:editor\/[\w.\/-]+|reading\/active\/[a-f0-9]+)$/);
     const old=storage.get(k),etag=old&&sha(old);
     const {etagMatches,etagDoesNotMatch}=opts.onlyIf;
     if(etagMatches!==undefined){
       if(etagMatches!==etag)return null;
     }else{
       assert.equal(etagDoesNotMatch,'*');
       if(old)return null;
     }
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
const inflate=async p=>{const r=await request(p,undefined,p.startsWith('/editor/')?token:'');assert.equal(r.status,200,p);return gunzipSync(Buffer.from(await r.arrayBuffer()))};
assert.equal(await (await request('/',undefined,token,stage)).text(),'prior reader');
assert.equal((await request('/',undefined,other,stage)).status,403);
for(const file of fs.readdirSync(dir).filter(x=>x.endsWith('.txt')).sort()){
 const b=Buffer.from(read(join(dir,file)).slice(4),'base64');
 const n=file.slice(0,3);
 const res=await request('/stage/'+n,b,token,stage);
 assert.equal(await res.text(),'Stored '+Number(n));
}
for(const p of ['/stage','/_import','/stage/001','/editor/history','/editor/evidence.json','/data/obsolete/report.json','/anything'])
 assert.equal((await request(p)).status,404,p);
for(const p of ['/', '/v02/','/v03/','/edition.json'])assert.equal((await request(p,undefined,'')).status,200,p);
for(const p of ['/editor','/editor/','/editor/text/','/editor/catalog.json','/editor/decisions','/editor/publish','/editor/draft','/editor/audit','/editor/queue.json','/editor/setup','/editor/setup/return']){
 for(const user of [other,''])assert.equal((await request(p,undefined,user)).status,403,p);
}
assert.equal((await request('/',undefined,other)).status,200);
for(const p of ['/editor/draft','/editor/publish','/editor/decisions']){
 for(const user of [other,''])assert.equal((await request(p,{},user)).status,403,p);
 assert.equal((await request(p,{},token,final,'https://example.com')).status,403,p);
}
for(const p of ['','text/','team/'])for(const file of ['index.html','app.js','style.css']){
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
const draftPath='/editor/draft',publishPath='/editor/publish';
const initial=await get(draftPath);
assert.equal(initial.version,'');
assert.equal(initial.base,before.version);
assert.deepEqual(initial.source,before.source);
assert.equal(initial.pending,false);
assert.equal(initial.ready,false);
const v=catalog[0],pkt=JSON.parse(await inflate(v.base+'part-2.json'));
const b=pkt.items.find(x=>x.id==='cal-v1-x0071-05'),t=pkt.translations.find(x=>x.ids[0]===b.id);
const change={volume:1,leaf:71,passage:b.id,baseLatin:b.text,baseEnglish:t.text,latin:b.text,english:t.text+' Example.'};
const source={format:1,changes:[...before.source.changes.filter(c=>c.passage!==b.id),change]};
const payload={version:initial.version,base:initial.base,source};
assert.equal((await request(draftPath,{...payload,base:'0'.repeat(64)})).status,409);
const stale={...payload,source:{format:1,changes:[{...change,baseLatin:'stale'}]}};
assert.equal((await request(draftPath,stale)).status,422);
assert.equal((await get(draftPath)).version,'');
// Two open tabs may both start from the same draft. Only one may save.
const race=await Promise.all([request(draftPath,payload),request(draftPath,payload)]);
assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
const saved=await race.find(r=>r.ok).json();
assert.ok(saved.version);
assert.equal(saved.base,before.version);
assert.ok(Number.isFinite(Date.parse(saved.saved)));
assert.deepEqual(saved.source,source);
assert.deepEqual(await get(draftPath),saved);
assert.equal((await request(draftPath,payload)).status,409);
const publish={version:saved.version,base:saved.base};
assert.equal((await request(publishPath,publish,other)).status,403);
assert.equal((await request(publishPath,publish)).status,503);
assert.deepEqual(await get(draftPath),saved);
const history=await get('/editor/audit');
const saves=history.items.filter(item=>item.action==='Saved draft');
assert.equal(saves.length,1);
assert.equal(saves[0].actor,email);
assert.ok(Number.isFinite(Date.parse(saves[0].time)));
assert.deepEqual(saves[0].passages,[change.passage]);
assert(!history.items.some(item=>item.action==='Published'));
assert(!JSON.stringify(history).includes(decision.note));
const reader=await request('/edition.json',undefined,other);
assert.equal(reader.status,200);
assert.deepEqual(await reader.json(),before);
assert.deepEqual(await (await request('/edition.json',undefined,'')).json(),before);
assert.equal(outbound,0);
console.log('Draft persistence, stale text, racing edits, private audit and disconnected publication passed.');

// Exercise the real manifest, credential encryption, installation checks,
// two-phase publication and recovery. Every upstream request is simulated.
const {generateKeyPairSync,randomBytes}=await import('node:crypto');
env.CALOV_APP_WRAP=randomBytes(32).toString('hex');
const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const pem=privateKey.export({type:'pkcs1',format:'pem'});
const owner={login:'wlslibrary',id:119974987},permissions={contents:'write',metadata:'read'};
const registration={owner,permissions,id:81,client_id:'Iv1.test',pem,slug:'fixture',events:[]};
const repo='/repos/wlslibrary/calov',file='editions/calov-systema/corrections.json';
const fileURL=repo+'/contents/'+file;
let upstream=before.source,writes=0,lost=true;
const blob=()=>sha(JSON.stringify(upstream)).slice(0,40);
const oldFetch=global.fetch;
global.fetch=async (url,opts)=>{
  if(!url.startsWith('https://api.github.com/'))return oldFetch(url,opts);
  const path=url.slice('https://api.github.com'.length);
  if(path.startsWith('/app-manifests/'))return Response.json(registration);
  if(path===repo+'/installation')return Response.json({app_id:81,id:39,account:owner,permissions,repository_selection:'selected'});
  if(path==='/app/installations/39/access_tokens')return Response.json({
    token:'example',permissions,expires_at:new Date(Date.now()+3600000).toISOString(),
    repositories:[{id:1502236079,full_name:'wlslibrary/calov'}],repository_selection:'selected'});
  if(path===fileURL+'?ref=main'){
    const bytes=Buffer.from(JSON.stringify(upstream));
    return Response.json({sha:blob(),path:file,type:'file',content:bytes.toString('base64'),encoding:'base64',size:bytes.length});
  }
  assert.equal(path,fileURL);
  assert.equal(opts.method,'PUT');
  const body=JSON.parse(opts.body);
  assert.equal(body.sha,blob());
  assert.match(body.message,/^Publish reviewed Calov text corrections\n\nCorrection-Ref: [0-9a-f-]{36}$/);
  const entry=JSON.parse(storage.get('calov/editor/journal-v1.json')).items.find(x=>x.action==='Started publication');
  assert.equal(body.message.split('Correction-Ref: ')[1],entry.draft);
  const next=JSON.parse(Buffer.from(body.content,'base64'));
  assert.deepEqual(next,writes?before.source:source);
  assert.ok(!JSON.stringify(body).includes(email));
  upstream=next;writes++;
  if(lost){lost=false;throw Error('Response lost after commit')}
  return Response.json({content:{sha:blob(),path:file},commit:{sha:'7'.repeat(40)}});
};
const setup='/editor/setup';
const form=(site=origin)=>final.fetch(new Request(origin+setup,{method:'POST',headers:{Origin:site,
  'Cf-Access-Jwt-Assertion':token,'Content-Type':'application/x-www-form-urlencoded'}}),env);
assert.equal((await form('https://other.example')).status,403);
const html=await (await form()).text(),state=html.match(/apps\/new\?state=([\w-]+)/)[1];
const manifest=JSON.parse(html.match(/name="manifest" value='([^']+)'/)[1]);
assert.equal(manifest.public,false);
assert.deepEqual(manifest.default_permissions,{contents:'write'});
const callback=setup+'/return?code='+'9'.repeat(40)+'&state=';
assert.equal((await request(callback+'wrong')).status,403);
assert.equal((await request(callback+state)).status,303);
assert(!storage.get('calov/editor/connection-v1.json').toString().includes('PRIVATE KEY'));
assert.equal((await form()).status,303);
assert.equal((await get(draftPath)).ready,true);
assert.equal((await request(publishPath,{...publish,source})).status,409);
upstream={format:1,changes:[{...change,english:'Different.'}]};
assert.equal((await request(publishPath,publish)).status,409);
assert.equal(writes,0);
upstream=before.source;
assert.equal((await request(publishPath,publish)).status,503);
assert.equal(writes,1);
assert.equal((await get('/edition.json')).version,before.version);
assert.equal((await get(draftPath)).pending,true);
assert.equal((await request(draftPath,{...payload,version:saved.version})).status,409);
// Also lose the final journal acknowledgment after the reader changes.
// A retry should finish the journal without a duplicate publish or commit.
const writeStored=env.SCANS.put;
let interrupt=true;
env.SCANS.put=async(k,b,opts)=>{
 if(k.endsWith('/journal-v1.json')&&interrupt&&JSON.parse(b).items[0].action==='Published'){
   interrupt=false;
   throw Error('Simulated interruption after reader activation');
 }
 return writeStored(k,b,opts);
};
assert.equal((await request(publishPath,publish)).status,503);
assert.deepEqual((await get('/edition.json')).source,source);
assert.equal((await get(draftPath)).pending,true);
const done=await request(publishPath,publish);
assert.equal(done.status,200);
const published=await get('/edition.json');
assert.deepEqual(published.source,source);
if(!before.source.changes.length){
 const page=await request('/read/0071.html',undefined,'');
 assert.equal(page.status,200);
 assert.ok((await page.text()).includes(' Example.'));
}
assert.equal(published.compiled.find(x=>x.block.id===change.passage).translation.text,change.english);
assert.equal((await request(publishPath,publish)).status,409);
assert.equal(writes,1);
assert.equal((await get(draftPath)).version,'');
assert(!JSON.stringify(published).includes(email));
const undo=await (await request(draftPath,{version:'',base:published.version,source:before.source})).json();
assert.equal((await request(publishPath,{version:undo.version,base:undo.base})).status,200);
assert.equal((await get('/edition.json')).version,before.version);
assert.equal(writes,2);
const entries=(await get('/editor/audit')).items;
assert.equal(entries.filter(e=>e.action==='Published').length,2);
assert.equal(entries[0].commit,'7'.repeat(40));
assert.equal(entries[0].actor,email);
assert.equal(entries[0].action,'Published');
assert.deepEqual(entries[0].passages,[change.passage]);
assert(!JSON.stringify(entries).includes('PRIVATE KEY'));
console.log('Private registration, connection, publication, lost-response retry and rollback passed.');

assert.equal((await request('/editor/audit?cursor=invalid')).status,400);
// Force an audit page rollover without issuing any further publications.
let editVersion='';
for(let k=0;k<24;k++){
 const save=await request(draftPath,{version:editVersion,base:before.version,source:k%2?before.source:source});
 assert.equal(save.status,200);
 editVersion=(await save.json()).version;
}
const recent=await get('/editor/audit');
assert.match(recent.cursor,/^[a-f0-9]{64}$/);
assert.equal(recent.items[0].action,'Cleared draft');
const page=await get('/editor/audit?cursor='+recent.cursor);
assert.equal(page.items.length,30);
assert.equal(page.items.filter(x=>x.action==='Published').length,2);
assert.equal(page.cursor,'');
assert.equal(writes,2);
console.log('Private history pagination and draft clearance passed.');

// A fresh two-account exercise with the same real signing and publishing
// logic. Preserve the preceding fixture for independent role and route tests.
{
 const snapshot=new Map(storage),original={writes,lost,upstream};
 writes=0;lost=true;upstream=before.source;
 const address='publisher@example.org',publisher=await sign(address);
 const team='/editor/team',version=(await get(team)).version;
 assert.equal((await request(team,{version,action:'grant',email:address,role:'publisher'})).status,200);
 const theirs=async()=>{
   const response=await request(draftPath,undefined,publisher);
   assert.equal(response.status,200);
   return response.json();
 };
 const mine={...payload,source:{format:1,changes:source.changes.map(c=>c.passage===change.passage?
   {...change,english:t.text+' Private.'}:c)}};
 // Recreate the single-editor journal exactly. Adding a user must not
 // expose or clear the existing draft, including on that user's first save.
 const admin=await (await request(draftPath,mine)).json();
 const key='calov/editor/journal-v1.json',old=JSON.parse(storage.get(key));
 old.draft=JSON.parse(storage.get('calov/editor/drafts/'+old.drafts[email].ref+'.json'));
 delete old.drafts;
 storage.set(key,Buffer.from(JSON.stringify(old)));
 assert.deepEqual(await get(draftPath),admin);
 assert.equal((await theirs()).version,'');
 assert.deepEqual((await theirs()).source,before.source);
 const pair=record=>({base:record.base,version:record.version});
 assert.equal((await request(publishPath,pair(admin),publisher)).status,409);
 assert.equal((await request(draftPath,{...payload,version:admin.version},publisher)).status,409);
 const concurrent=await Promise.all([
   request(draftPath,{...mine,version:admin.version}),request(draftPath,payload,publisher)
 ]);
 assert.deepEqual(concurrent.map(r=>r.status),[200,200]);
 let [own,second]=await Promise.all(concurrent.map(r=>r.json()));
 assert.notEqual(own.version,second.version);
 assert.deepEqual(await get(draftPath),own);
 assert.deepEqual(own.source,mine.source);
 assert.deepEqual(await theirs(),second);
 assert.deepEqual(second.source,payload.source);
 assert.equal((await request(publishPath,pair(second))).status,409);
 assert.equal((await request(publishPath,pair(own),publisher)).status,409);
 assert.equal(writes,0);
 // An interrupted commit reserves the shared publication slot without
 // hijacking the other editor's draft. A retry must not commit twice.
 assert.equal((await request(publishPath,pair(second),publisher)).status,503);
 assert.equal(writes,1);
 assert.equal((await theirs()).pending,true);
 assert.deepEqual(await get(draftPath),own);
 const blocked=await request(publishPath,pair(own));
 assert.equal(blocked.status,409);
 assert.match((await blocked.json()).error,/unfinished/);
 // Race another editor's save with the commit checkpoint. The journal must
 // keep both changes without forcing a second write to GitHub.
 const put=env.SCANS.put,priorVersion=own.version;
 env.SCANS.put=async(k,b,opts)=>{
   if(k===key&&JSON.parse(b).items[0].action==='Committed corrections'&&own.version===priorVersion){
     const save=await request(draftPath,{...mine,version:priorVersion});
     assert.equal(save.status,200);
     own=await save.json();
   }
   return put(k,b,opts);
 };
 assert.equal((await request(publishPath,pair(second),publisher)).status,200);
 env.SCANS.put=put;
 assert.notEqual(own.version,priorVersion);
 assert.equal(writes,1);
 assert.equal((await theirs()).version,'');
 const live=await get('/edition.json');
 assert.deepEqual(live.source,source);
 assert.ok(!JSON.stringify(live).includes(address));
 assert.deepEqual(await get(draftPath),own);
 assert.equal((await request(publishPath,pair(own))).status,409);
 assert.equal((await request(draftPath,{...mine,version:own.version})).status,409);
 const cleared=await request(draftPath,{base:live.version,version:own.version,source:live.source});
 assert.equal(cleared.status,200);
 assert.equal((await cleared.json()).version,'');
 const history=(await get('/editor/audit')).items;
 assert.equal(history.find(entry=>entry.action==='Published').actor,address);
 assert.ok(!JSON.stringify(history).includes('Private.'));
 storage.clear();
 for(const [key,value] of snapshot)storage.set(key,value);
 ({writes,lost,upstream}=original);
 console.log('Legacy draft, isolated concurrent saves, publication lock, recovery and conflict checks passed.');
}

writes=0; lost=false; upstream=before.source;
await (await import('./team.mjs')).testTeam({request,sign,token,email,other,decision,payload,before});
assert.equal(writes,1);

// Future Calov hostname is opt-in and scoped to its own Access audience.
// A different edition cannot inherit this application's users or session.
{
 const site='https://calov.editions.wls.edu',sibling='https://another.editions.wls.edu';
 const audience='2'.repeat(64),member='colleague@example.org';
 const local=await sign(member),custom=await sign(member,{aud:[audience]});
 const visit=(path,identity='',host=site)=>final.fetch(new Request(host+path,{
   headers:{'Cf-Access-Jwt-Assertion':identity}}),env);
 assert.equal((await visit('/')).status,403);
 assert.equal((await visit(draftPath,custom)).status,403);
 env.CALOV_CUSTOM_AUD=audience;
 assert.equal((await visit('/')).status,200);
 assert.equal((await visit(draftPath)).status,403);
 assert.equal((await visit(draftPath,local)).status,403);
 assert.equal((await visit(draftPath,custom,sibling)).status,403);
 assert.equal((await visit(draftPath,custom,origin)).status,403);
 assert.equal((await visit(draftPath,local,origin)).status,200);
 const account=await (await visit(draftPath,custom)).json();
 assert.equal(account.email,member);
 assert.equal(account.role,'editor');
 const changedAccount=await final.fetch(new Request(site+draftPath,{method:'POST',headers:{
   'Cf-Access-Jwt-Assertion':custom,'X-Calov-Editor':'1','X-Calov-Account':email,
   'Content-Type':'application/json',Origin:site},body:JSON.stringify(payload)}),env);
 assert.equal(changedAccount.status,403);
 assert.equal((await visit(setup,custom)).status,403);
 const connection=await visit(setup,await sign(email,{aud:[audience]}));
 assert.equal(connection.status,200);
 assert.match(await connection.text(),/Publishing connected/);
 delete env.CALOV_CUSTOM_AUD;
 console.log('Custom hostname, audience isolation and retained publishing connection passed.');
}
