// Local test after building the site and generating /tmp/import-scans.mjs or supplying --importer PATH.
// Generates only throwaway fixture keys. All network requests are mocked.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {join,resolve}=require('node:path');
const {tmpdir}=require('node:os');
const {execFileSync}=require('node:child_process');
const {gunzipSync,gzipSync}=require('node:zlib');
const {createHash}=require('node:crypto');
const {pathToFileURL}=require('node:url');
const root=resolve(__dirname,'..'),site=join(root,'build-private/site');
const output=fs.mkdtempSync(join(tmpdir(),'calov-route-'));

async function test(){
  const host='review.example.org',origin='https://'+host,aud='b'.repeat(64),email='editor@example.org';
  execFileSync('python3',[join(root,'hosting/dashboard.py'),'--team','fixture','--aud',aud,'--host',host,
    '--email',email,'--out',output,...process.argv.slice(2)],{stdio:'inherit'});
  const load=async file=>(await import(pathToFileURL(join(output,file)))).default;
  const admin=await load('worker.mjs'), final=await load('read-only.mjs');
  // Use a one-object earlier version. During staging its landing page must
  // stay readable, including after all new (different) objects are present.
  const old=gzipSync('Earlier edition');
  const hash=createHash('sha256').update(old).digest('hex');
  const prior=join(output,'prior.mjs');
  const priorText=fs.readFileSync(join(output,'read-only.mjs'),'utf8')
    .replace(/^const directory = .*;$/m,'const directory = '+JSON.stringify({'/index.html':[0,old.length]})+';')
    .replace(/^const packets = .*;$/m,'const packets = '+JSON.stringify([[hash,old.length]])+';');
  fs.writeFileSync(prior,priorText);
  const combine=()=>execFileSync('python3',[join(root,'hosting/stage-update.py'),'--previous',prior,'--release',output],{stdio:'pipe'});
  fs.writeFileSync(prior,priorText.replace(host,'wrong.example.org'));
  assert.throws(combine);
  fs.writeFileSync(prior,priorText);
  combine();
  const upgrade=await load('stage-update.mjs');
  const alg={name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'};
  const pair=await crypto.subtle.generateKey({...alg,modulusLength:2048,publicExponent:new Uint8Array([1,0,1])},true,['sign','verify']);
  const key={...await crypto.subtle.exportKey('jwk',pair.publicKey),kid:'fixture'};
  const iss='https://fixture.cloudflareaccess.com';
  global.fetch=async url=>{
    assert.equal(url,iss+'/cdn-cgi/access/certs');
    return Response.json({keys:[key]});
  };
  const encode=data=>Buffer.from(JSON.stringify(data)).toString('base64url');
  async function sign(address){
    const payload={email:address,iss,aud:[aud],type:'app',exp:Math.floor(Date.now()/1000)+100};
    const value=encode({kid:'fixture',alg:'RS256'})+'.'+encode(payload);
    const signature=await crypto.subtle.sign(alg,pair.privateKey,new TextEncoder().encode(value));
    return value+'.'+Buffer.from(signature).toString('base64url');
  }
  const token=await sign(email), other=await sign('other@example.org');
  const stored=new Map();
  const env={SCANS:{
    async put(path,data,opts){
      assert.equal(path,'calov/site/sha256/'+Buffer.from(opts.sha256).toString('hex'));
      stored.set(path,Buffer.from(data));return {size:data.length};
    },
    async get(path,{range:{offset,length}={}}={}){
      const data=stored.get(path);
      return data && {body:new Response(data.subarray(offset,offset+length)).body,size:data.length};
    },async head(){return null}
  }};
  function request(worker,path,body,jwt=token,source=origin){
    const headers={'Cf-Access-Jwt-Assertion':jwt};
    if(body)Object.assign(headers,{'Content-Type':'application/octet-stream',Origin:source});
    return worker.fetch(new Request(origin+path,{body,method:body?'POST':'GET',headers}),env);
  }
  for(const path of ['/stage','/','/media/v01/0001/full.jpg']){
    for(const invalid of ['',other])assert.equal((await request(admin,path,null,invalid)).status,403);
  }
  assert.equal((await request(final,'/stage')).status,404);
  assert.equal((await request(admin,'/stage')).status,200);
  assert.equal((await request(admin,'/stage',null,await sign(email.toUpperCase()))).status,200);
  const redirect=await request(final,'/media/v01/0050/reading.webp');
  assert.equal(redirect.status,307);
  assert.equal(redirect.headers.get('Location'),'/media/v01/0050/full.jpg');
  const files=fs.readdirSync(output).filter(x=>x.endsWith('.txt')).sort();
  for(const f of files){
    const packet=fs.readFileSync(join(output,f),'ascii');
    assert.ok(packet.length<=300000);
    const [id,text]=packet.split(':'), data=Buffer.from(text,'base64'), route='/stage/'+id;
    if(id==='001'){
      assert.equal((await request(admin,route,data,token,'https://other.example.org')).status,403);
      assert.equal((await request(admin,route,data,other)).status,403);
      assert.equal((await request(admin,route,data.slice(1))).status,400);
      assert.equal((await request(admin,route,Buffer.alloc(data.length))).status,422);
      assert.equal((await request(final,route,data)).status,405);
      assert.equal(stored.size,0);
    }
    assert.equal(await (await request(admin,route,data)).text(),'Stored '+Number(id));
  }
  stored.clear();
  stored.set('calov/site/sha256/'+hash,old);
  const readPrior=async()=>assert.equal(gunzipSync(Buffer.from(await (await request(upgrade,'/')).arrayBuffer())).toString(),'Earlier edition');
  await readPrior();
  assert.equal((await request(upgrade,'/stage',null,other)).status,403);
  assert.match(await (await request(upgrade,'/stage')).text(),new RegExp(files.length+' signed-in review packets'));
  for(const f of files){
    const [id,text]=fs.readFileSync(join(output,f),'ascii').split(':');
    assert.equal(await (await request(upgrade,'/stage/'+id,Buffer.from(text,'base64'))).text(),'Stored '+Number(id));
  }
  await readPrior();
  console.log('Verified the prior protected reader throughout staging.');
  let count=0;
  for(const relative of fs.readdirSync(site,{recursive:true})){
    const path=join(site,relative);
    if(!fs.statSync(path).isFile())continue;
    const resp=await request(final,relative==='index.html'?'/':'/'+relative);
    assert.equal(resp.status,200,relative);
    assert.equal(resp.headers.get('Content-Encoding'),'gzip');
    assert.deepEqual(gunzipSync(Buffer.from(await resp.arrayBuffer())),fs.readFileSync(path),relative);
    count++;
  }
  console.log('Verified exact Access user, fixed-size authenticated staging and recovery of '+count+' assets.');
}
test().finally(()=>fs.rmSync(output,{recursive:true,force:true})).catch(err=>{console.error(err);process.exitCode=1});
