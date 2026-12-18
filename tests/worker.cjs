// Node 22+. All keys are generated for this test. No Cloudflare requests.
'use strict';
const assert=require('node:assert/strict');
const config=require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../hosting/wrangler.example.jsonc'),'utf8');
const template=JSON.parse(config);
assert.equal(template.assets.run_worker_first,true);
assert.equal(template.workers_dev,false);
assert.equal(template.preview_urls,false);
assert.equal(template.r2_buckets[0].binding,'SCANS');

async function main(){
  const worker=(await import('../hosting/worker.mjs')).default;
  const alg={name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'};
  const pair=await crypto.subtle.generateKey({...alg,modulusLength:2048,publicExponent:new Uint8Array([1,0,1])},true,['sign','verify']);
  const jwk={...await crypto.subtle.exportKey('jwk',pair.publicKey),kid:'test-key'};
  const iss='https://fixture.cloudflareaccess.com',aud='b'.repeat(64),release='a'.repeat(64);
  global.fetch=async (url,options)=>{
    assert.equal(options.redirect,'manual');
    assert.equal(url,iss+'/cdn-cgi/access/certs');
    return Response.json({keys:[jwk]});
  };
  let visits=0;
  const body='image';
  const find=async key=>{
    visits++;
    if (key.includes('0002')) return null;
    assert.match(key,new RegExp('^calov/'+release+'/v01/0050/'));
    return {body,size:body.length,httpEtag:'"hash"'};
  };
  const env={REVIEW_HOST:'reader.example.org',ACCESS_TEAM:'fixture',ACCESS_AUD:aud,MEDIA_RELEASE:release,
    ASSETS:{fetch:async()=>{visits++;return new Response('reader')}},
    SCANS:{head:find,get:find}};
  const now=Math.floor(Date.now()/1000);
  const base={iss,aud:[aud],type:'app',email:'editor@example.org',exp:now+60};
  const encode=data=>Buffer.from(JSON.stringify(data)).toString('base64url');
  const sign=async change=>{
    const content=encode({alg:'RS256',kid:jwk.kid})+'.'+encode({...base,...change});
    const signature=await crypto.subtle.sign(alg,pair.privateKey,new TextEncoder().encode(content));
    return content+'.'+Buffer.from(signature).toString('base64url');
  };
  const access=await sign({});
  const get=(path,token,method='GET',host=env.REVIEW_HOST)=>worker.fetch(new Request('https://'+host+path,
    {method,headers:token?{'Cf-Access-Jwt-Assertion':token}:{}}),env);
  const media='/media/v01/0050/';
  const fake=access.split('.');
  fake[2]=(fake[2][0]==='A'?'B':'A')+fake[2].slice(1);
  for (const path of ['/','/index.html','/data/reader.json',media+'full.jpg']){
    for(const token of [null,'junk',fake.join('.'),await sign({aud:['other']}),await sign({exp:now-4}),
      await sign({iss:'https://another.example'}),await sign({nbf:now+3600}),await sign({type:'org'}),await sign({email:''})]){
      assert.equal((await get(path,token)).status,403,path);
    }
    assert.equal((await get(path,access,'GET','other.example')).status,403);
    assert.equal((await get(path,access,'PUT')).status,405);
  }
  for(const path of ['/media/','/media/v01/0000/full.jpg','/media/v01/1347/thumb.webp',media+'manifest.json']){
    assert.equal((await get(path,access)).status,404);
  }
  assert.equal(visits,0);
  assert.equal(await (await get('/',access)).text(),'reader');
  assert.equal((await get('/media/v01/0002/reading.webp',access)).status,404);
  for(const file of ['full.jpg','reading.webp','thumb.webp']){
    for(const method of ['HEAD','GET']){
      const result=await get(media+file,access,method);
      assert.equal(result.status,200);
      assert.equal(result.headers.get('content-type'),file.endsWith('jpg')?'image/jpeg':'image/webp');
      assert.equal(result.headers.get('cache-control'),'private, no-store');
      assert.equal(await result.text(),method==='HEAD'?'':body);
    }
  }
  console.log('Verified private routing, JWT acceptance and rejection, R2 paths, GET and HEAD.');
}
main().catch(err=>{console.error(err);process.exitCode=1});
