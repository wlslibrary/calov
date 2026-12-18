// Run from a checkout with node tests/import-scans.cjs [--inventory trees.json].
// All HTTP and bucket operations are mocked. No account access is required.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {tmpdir}=require('node:os');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const dir=fs.mkdtempSync(path.join(tmpdir(),'calov-import-'));
async function test(){
  const moduleFile=path.join(dir,'generated.mjs');
  execFileSync('python3',[path.join(root,'hosting/import_scans.py'),'--output',moduleFile,...process.argv.slice(2)]);
  const {ensureScan,importScans}=await import(pathToFileURL(moduleFile).href);
  const release='7d6a0abd9f2ed757cc5d97236ee2c4cb6647f519e5c37b3073e5d18e65da5e44';
  const folder=JSON.parse(fs.readFileSync(path.join(root,'editions/calov-systema/work.json'),'utf8')).directory;
  const source='https://raw.githubusercontent.com/wlslibrary/calov/505f958f1543d95d68619cf20ab721f8f2fbfb7f/'+folder+'/';
  const objects=new Map();
  let puts=0,reads=0,fetches=0,mode='ok';
  const env={REVIEW_HOST:'review.example.org',MEDIA_RELEASE:release,
    SCANS:{
      async head(key){reads++;return objects.get(key)||null},
      async put(key,body,options){
        puts++;
        assert.equal(options.onlyIf.get('if-none-match'),'*');
        assert.equal(options.httpMetadata.contentType,'image/jpeg');
        assert(body instanceof ReadableStream);
        assert(!objects.has(key));
        const bytes=Buffer.from(await new Response(body).arrayBuffer());
        const sum=createHash('md5').update(bytes).digest();
        assert.equal(sum.toString('hex'),Buffer.from(options.md5).toString('hex'));
        const result={size:bytes.length,checksums:{md5:sum}};
        if(mode==='race'){
          objects.set(key,{...result,size:1});
          return null;
        }
        objects.set(key,result);
        return result;
      }
    }};
  global.fetch=async(url,options)=>{
    fetches++;
    assert.equal(options.method,'GET');
    assert.equal(options.redirect,'manual');
    assert(url.startsWith(source));
    const encoded=url.slice(source.length);
    const name=decodeURIComponent(encoded);
    assert.match(name,/^\d{4}_[A-Za-z_0-9 ]+\.jpg$/);
    assert.equal(encodeURIComponent(name),encoded);
    if(mode==='limit')return new Response(null,{status:429,headers:{'Retry-After':'300'}});
    if(mode==='forbidden')return new Response(null,{status:403});
    if(mode==='redirect')return Response.redirect('https://untrusted.example.org/');
    const bytes=fs.readFileSync(path.join(root,folder,name));
    if(mode==='corrupt')bytes[10]^=1;
    return new Response(bytes,{headers:{'Content-Type':'image/jpeg','Content-Length':String(mode==='short'?10:bytes.length)}});
  };
  const seq=50,key='calov/'+release+'/v01/0050/full.jpg';
  const post=(body,method='POST',origin='https://review.example.org',suffix='/_import')=>importScans(new Request('https://review.example.org'+suffix,{
    method,headers:{origin,'Content-Type':'application/json'},body:body&&JSON.stringify(body)}),env);
  const one={start:seq,limit:1};
  assert.equal((await post(null,'GET')).status,405);
  assert.equal((await post(one,'POST','https://elsewhere.example')).status,403);
  assert.equal((await post(one,'POST',undefined,'/_import?url=another')).status,404);
  for(const body of [{}, {...one,source:'elsewhere'}, {start:0,limit:1}, {start:1346,limit:2},
      {start:5,limit:6}, {start:2,limit:-1}, {start:'1',limit:1}, {start:4.5,limit:1}, 'a'.repeat(290)])
    assert.equal((await post(body)).status,400);
  await assert.rejects(ensureScan(seq,{...env,MEDIA_RELEASE:'0'.repeat(64)}));
  await assert.rejects(ensureScan('../',env));
  assert.equal(fetches+reads+puts,0);
  mode='short';
  assert.equal((await post(one)).status,502);
  mode='forbidden';
  assert.equal((await post(one)).status,502);
  mode='redirect';
  assert.equal((await post(one)).status,502);
  assert.equal(puts,0);
  mode='corrupt';
  assert.equal((await post(one)).status,503);
  assert.equal(objects.size,0);
  mode='race';
  assert.equal((await post(one)).status,409);
  const before=fetches;
  await assert.rejects(ensureScan(seq,env),/conflicts/);
  assert.equal(fetches,before);
  objects.clear();
  mode='ok';
  assert.equal(await ensureScan(seq,env),key);
  assert.deepEqual(await (await post({start:50,limit:2})).json(),{start:50,verified:2,next:52});
  assert.equal(fetches,before+2);
  assert.equal((await post({start:276,limit:1})).status,200);
  mode='limit';
  const response=await post({start:51,limit:5});
  assert.equal(response.status,429);
  assert.equal((await response.json()).failed,52);
  assert(Number(response.headers.get('retry-after'))>=299);
  const total=fetches;
  assert.equal((await post({start:52,limit:1})).status,429);
  assert.equal(await ensureScan(seq,env),key);
  assert.equal(fetches,total);
  console.log('Checked scan import boundaries, source pin, streamed hashes, conflicts, retries and throttling.');
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>fs.rmSync(dir,{recursive:true,force:true}));
