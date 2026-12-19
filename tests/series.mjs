// Run after hosting/series.py. Set the second argument to test another build directory.
import {strict as assert} from 'node:assert';
import fs from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
const root=resolve(process.argv[3]||'build-private/review-3'),dir=resolve(process.argv[2]);
const email='approved@example.org',aud='0'.repeat(64),sha=b=>createHash('sha256').update(b).digest('hex');
const read=file=>fs.readFileSync(file,'utf8');
const auth=read(new URL('../hosting/worker.mjs',import.meta.url)).split('export default {')[0]
 .replace('!!claims.email','claims.email.toLowerCase() === env.REVIEW_EMAIL.toLowerCase()');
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
 if(mode==='read-only')assert(!script.includes('.put(')&&!script.includes('/stage'));
 return (await import('data:text/javascript;base64,'+Buffer.from(script).toString('base64'))).default;
}
const stage=await fixture('stage'),final=await fixture('read-only');
  const alg={name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},iss='https://fixture.cloudflareaccess.com';
  const pair=await crypto.subtle.generateKey({...alg,modulusLength:2048,publicExponent:new Uint8Array([1,0,1])},true,['sign','verify']);
  const key={...await crypto.subtle.exportKey('jwk',pair.publicKey),kid:'fixture'};
  const enc=data=>Buffer.from(JSON.stringify(data)).toString('base64url');
  async function sign(address){
    const value=enc({kid:'fixture',alg:'RS256'})+'.'+enc({email:address,iss,aud:[aud],type:'app',exp:Date.now()/1000+100});
    return value+'.'+Buffer.from(await crypto.subtle.sign(alg,pair.privateKey,new TextEncoder().encode(value))).toString('base64url');
  }
  const token=await sign(email),other=await sign('other@example.org');
global.fetch=async url=>{assert.equal(url,iss+'/cdn-cgi/access/certs');return Response.json({keys:[key]})};
const packets=new Map(),origin='https://example.org';
const env={SCANS:{
 async get(key,{range}){
   const body=packets.get(key);
   if(!body)return null;
   return {size:body.length,body:new Response(body.subarray(range.offset,range.offset+range.length)).body};
 },
 async put(key,b,opts){
   assert.equal(key,'calov/site/sha256/'+sha(b));
   assert.equal(Buffer.from(opts.sha256).toString('hex'),sha(b));
   packets.set(key,Buffer.from(b));
   return {size:b.length};
 }
}};
const req=(worker,p,jwt=token,body,site=origin,method=body?'POST':'GET')=>
 worker.fetch(new Request(origin+p,{method,body,headers:{Origin:site,'Cf-Access-Jwt-Assertion':jwt,
 'Content-Type':'application/octet-stream'}}),env);
assert.equal(await (await req(stage,'/')).text(),'prior reader');
assert.equal((await req(stage,'/stage')).status,200);
for(const jwt of ['',other]){
 assert.equal((await req(stage,'/stage',jwt)).status,403);
 assert.equal((await req(stage,'/stage/001',jwt,Buffer.of(1))).status,403);
}
assert.equal((await req(final,'/')).status,503);
for(const name of fs.readdirSync(dir).filter(n=>/^\d{3}\.txt$/.test(n)).sort()){
 const raw=read(join(dir,name)),n=name.slice(0,3),p='/stage/'+n;
 assert.equal(raw.slice(0,4),n+':');
 const b=Buffer.from(raw.slice(4),'base64');
 if(n==='001'){
   assert.equal((await req(stage,p,token,b,'https://other.example.org')).status,403);
   assert.equal((await req(stage,p,token,b.subarray(1))).status,400);
   assert.equal((await req(stage,p,token,Buffer.alloc(b.length))).status,422);
   assert.equal(packets.size,0);
 }
 assert.equal(await (await req(stage,p,token,b)).text(),'Stored '+Number(n));
}
const release=JSON.parse(read(join(root,'release.json')));
for(const r of release.volumes){
 const id='v'+String(r.number).padStart(2,'0'),prefix=r.number===1?'/':'/'+id+'/';
 const site=join(root,id,'site'),files=Object.keys(JSON.parse(read(join(site,'manifest.json'))).sha256).concat('manifest.json');
 assert.equal(files.length,r.assets);
 for(const jwt of ['',other])assert.equal((await req(final,prefix,jwt)).status,403);
 if(r.number>1)assert.equal((await req(final,prefix.slice(0,-1))).headers.get('location'),prefix);
 assert.equal((await req(final,prefix,token,undefined,origin,'HEAD')).status,200);
 assert.equal((await req(final,prefix,token,Buffer.of(1))).status,405);
 for(const key of files.concat('')){
   const res=await req(final,prefix+key);
   assert.equal(res.status,200,key);
   assert.equal(res.headers.get('cache-control'),'private, no-store');
   assert.equal(sha(gunzipSync(Buffer.from(await res.arrayBuffer()))),sha(fs.readFileSync(join(site,key||'index.html'))),key);
 }
 console.log(id,files.length,'assets verified');
}
for(const p of ['/stage','/_import','/stage/001'])assert.equal((await req(final,p)).status,404);
console.log('Verified approved reviewer, restricted staging, continuity and read-only switchover.');
