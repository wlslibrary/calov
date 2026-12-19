// No network. Simulates signed requests to the old and new dashboard paths.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const {gunzipSync}=require('node:zlib'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'mounted-'));
const tmp=(...paths)=>path.join(dir,...paths);
const write=(file,bytes)=>{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,bytes)};
const checksum=b=>createHash('sha256').update(b).digest('hex');
const run=(...args)=>execFileSync('python3',args,{cwd:root,stdio:'pipe'});
const extra=process.argv.slice(2);
const load=async name=>(await import(pathToFileURL(tmp(name)))).default;
const commit='e837f44ed4f7de2e1048d6399f4ae3a293be9a49';
const {revision,sourceCommit}=require('../docs/edition/volume-01-review-2.json');
const site=tmp('site'),src='data/abcdef/source.xml',part='data/'+revision.slice(0,20)+'/part-0.json';
const host='example.org',origin='https://'+host,aud='b'.repeat(64),email='approved@example.org';
async function check(){
  const files={'index.html':'Second','data/abcdef/source.xml':'<TEI/>','data/abcdef/part-1.json':'{}'};
  for(let n=1;n<=726;n++)files['read/'+String(n).padStart(4,'0')+'.html']='Leaf '+n;
  const sha256={};
  for(const [k,value] of Object.entries(files)){write(tmp('site',k),value);sha256[k]=checksum(value)}
  write(tmp('site','manifest.json'),JSON.stringify({sourceCommit:commit,sha256}));
  write(tmp('first','index.html'),'First');write(tmp('first','manifest.json'),'{}');write(tmp('first',src),'<TEI/>');write(tmp('first',part),'{}');
  run('hosting/import_scans.py','--output',tmp('pin.mjs'),...extra);
  run('-c',`import sys
sys.path.insert(0,"hosting")
import dashboard as d
from types import SimpleNamespace
d.SITE=d.Path(sys.argv[1])
d.generate(SimpleNamespace(team="fixture",aud="${aud}",email="${email}",host="${host}",out=d.Path(sys.argv[2]),importer=d.Path(sys.argv[3])))`,tmp('first'),tmp('before'),tmp('pin.mjs'));
  const args=['hosting/add-volume.py','--previous',tmp('before','read-only.mjs'),...extra];
  run(...args,'--scans-only','--out',tmp('scan'));
  run(...args,'--site',site,'--out',tmp('both'));
  run('hosting/add-volume.py','--previous',tmp('both','read-only.mjs'),'--site',site,'--out',tmp('update'),...extra);
  assert.deepEqual(fs.readFileSync(tmp('both','read-only.mjs')),fs.readFileSync(tmp('update','read-only.mjs')));
  // The shell and manifest overlay also fills a missing section of image-only leaves.
  const shell='Volume I '+revision+' Open /v02/';
  write(tmp('nav','index.html'),shell);
  const last=part.replace('part-0','part-42'),empty=JSON.stringify({revision,items:[],translations:[]});
  write(tmp('nav',last),empty);
  write(tmp('nav','manifest.json'),JSON.stringify({revision,sourceCommit,sha256:{'index.html':checksum(shell),[last]:checksum(empty)}}));
  run(...args,'--site',site,'--first-site',tmp('nav'),'--out',tmp('nav-both'));
  assert.throws(()=>run(...args,'--site',site,'--first-site',tmp('nav'),
    '--first-data-prefix','f'.repeat(20),'--out',tmp('wrong-prefix')));
  const deployed='9a30c66a5862ab25069f';
  const linked=shell+' data/'+revision.slice(0,20)+'/';
  write(tmp('nav','index.html'),linked);
  write(tmp('nav',part),revision);
  write(tmp('nav','manifest.json'),JSON.stringify({revision,sourceCommit,sha256:{'index.html':checksum(linked),[part]:checksum(revision),[last]:checksum(empty)}}));
  run('hosting/add-volume.py','--site',site,'--first-site',tmp('nav'),
    '--first-data-prefix',deployed,'--out',tmp('reader050'),...extra);
  const bytes=Buffer.concat(fs.readdirSync(tmp('reader050')).filter(x=>x.endsWith('.txt')).sort().map(
      n=>Buffer.from(fs.readFileSync(tmp('reader050',n),'utf8').slice(4),'base64')));
  const table=JSON.parse(fs.readFileSync(tmp('reader050','read-only.fragment'),'utf8').match(/const directory = (.*);/)[1]);
  const overlay=k=>{const [i,l]=table['/first/'+k];return gunzipSync(bytes.subarray(i,i+l)).toString()};
  const updated=JSON.parse(overlay('manifest.json'));
  assert.equal(updated.revision.slice(0,20),deployed);
  assert.deepEqual(JSON.parse(overlay('data/'+deployed+'/part-42.json')),{revision:updated.revision,items:[],translations:[]});
  assert.equal(updated.sha256['data/'+deployed+'/part-0.json'],checksum(updated.revision));
  assert.equal(checksum(overlay('index.html')),updated.sha256['index.html']);
  assert.ok(overlay('index.html').includes('data/'+deployed+'/'));
  write(tmp('nav','index.html'),'different');
  assert.throws(()=>run(...args,'--site',site,'--first-site',tmp('nav'),'--out',tmp('bad-nav')));
  write(tmp('site',src),'altered');
  assert.throws(()=>run(...args,'--site',site,'--out',tmp('bad')));
  const old=await load('before/worker.mjs'),scan=await load('scan/stage-update.mjs'),
        stage=await load('both/stage-update.mjs'),final=await load('both/read-only.mjs'),update=await load('update/stage-update.mjs');
  const alg={name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},iss='https://fixture.cloudflareaccess.com';
  const pair=await crypto.subtle.generateKey({...alg,modulusLength:2048,publicExponent:new Uint8Array([1,0,1])},true,['sign','verify']);
  const key={...await crypto.subtle.exportKey('jwk',pair.publicKey),kid:'fixture'};
  const enc=data=>Buffer.from(JSON.stringify(data)).toString('base64url');
  async function sign(address){
    const value=enc({kid:'fixture',alg:'RS256'})+'.'+enc({email:address,iss,aud:[aud],type:'app',exp:Date.now()/1000+100});
    return value+'.'+Buffer.from(await crypto.subtle.sign(alg,pair.privateKey,new TextEncoder().encode(value))).toString('base64url');
  }
  const token=await sign(email),other=await sign('other@example.org');
  const store=new Map();let imageGets=0;
  const binding={SCANS:{
    async head(k){return store.get(k)},
    async get(k,{range}={}){
      const item=store.get(k);if(!item)return null;
      const b=item.data;
      return {...item,body:new Response(range?b.subarray(range.offset,range.offset+range.length):b).body};
    },
    async put(k,stream,opts){
      const data=Buffer.from(await new Response(stream).arrayBuffer());
      if(opts.sha256)assert.equal(k,'calov/site/sha256/'+checksum(data));
      else {
        assert.equal(opts.onlyIf.get('if-none-match'),'*');
        assert.equal(k,'calov/1a449111fd4ae32bb931c75736b3fc4678a08293fe1b54dcbb8c4fe7721f438b/v02/0001/full.jpg');
        assert(!store.has(k));assert.equal(Buffer.from(opts.md5).toString('hex'),'bb25a24cfa47bbdc3dbeaa9f5af2718d');
      }
      const item={data,size:data.length,checksums:{md5:opts.md5}};store.set(k,item);return item;
    }
  }};
  global.fetch=async url=>{
    if(url===iss+'/cdn-cgi/access/certs')return Response.json({keys:[key]});
    assert(url.startsWith('https://raw.githubusercontent.com/wlslibrary/calov/'+commit+'/sources/'));
    assert(url.endsWith('/Systema-Locorum-Theologicorum-Vol-2-De-C/0001_p001.jpg'));
    imageGets++;
    return new Response(Buffer.alloc(588442),{headers:{'Content-Type':'image/jpeg','Content-Length':'588442'}});
  };
  const req=(w,p,body,jwt=token,source=origin,method=body?'POST':'GET')=>w.fetch(new Request(origin+p,{body,method,headers:{
    'Cf-Access-Jwt-Assertion':jwt,Origin:source,'Content-Type':p==='/_import'?'application/json':'application/octet-stream'}}),binding);
  const upload=async(w,folder)=>{
    for(const f of fs.readdirSync(tmp(folder)).filter(f=>f.endsWith('.txt'))){
      const [id,b]=fs.readFileSync(tmp(folder,f),'ascii').split(':'),data=Buffer.from(b,'base64');
      const p='/stage/'+id;
      assert.equal((await req(w,p,Buffer.alloc(data.length))).status,422);
      assert.equal((await req(w,p,data,token,'https://other.example.org')).status,403);
      assert.equal(await (await req(w,p,data)).text(),'Stored '+Number(id));
    }
  };
  const read=async(w,p)=>gunzipSync(Buffer.from(await (await req(w,p)).arrayBuffer())).toString();
  const jpeg='/media/v02/0001/full.jpg';
  for(const p of ['/','/stage','/_import','/v02/','/media/v01/0001/full.jpg',jpeg])
    for(const w of [scan,stage,final])for(const bad of ['',other])assert.equal((await req(w,p,null,bad)).status,403);
  await upload(old,'before');
  for(const w of [scan,stage,final,update])assert.equal(await read(w,'/'),'First');
  assert.equal((await req(scan,'/stage')).status,404);
  assert.equal((await req(stage,'/v02/')).status,404);
  assert.match(await (await req(scan,'/_import')).text(),/726 original JPEGs/);
  const one=JSON.stringify({start:1,limit:1});
  assert.equal((await req(scan,'/_import',one,token,'https://other.example.org')).status,403);
  assert.equal((await req(scan,'/_import',JSON.stringify({start:726,limit:2}))).status,400);
  assert.equal((await req(final,jpeg,null,token,origin,'HEAD')).status,404);
  assert.equal(imageGets,0);
  assert.deepEqual(await (await req(scan,'/_import',one)).json(),{start:1,verified:1,next:2});
  assert.equal((await req(stage,'/_import',one)).status,200);
  assert.equal((await req(final,jpeg)).status,200);
  assert.equal(imageGets,1);
  assert.equal((await req(final,'/media/v02/0727/full.jpg')).status,404);
  assert.equal((await req(final,'/media/v02/0726/reading.webp')).headers.get('Location'),'/media/v02/0726/full.jpg');
  assert.equal((await req(final,'/media/v01/1346/reading.webp')).headers.get('Location'),'/media/v01/1346/full.jpg');
  assert.equal((await req(final,'/v02')).headers.get('Location'),'/v02/');
  assert.equal((await req(final,'/_import')).status,404);
  assert.equal((await req(final,'/stage')).status,404);
  assert.equal((await req(final,'/_import',one)).status,405);
  await upload(stage,'both');
  for(const w of [final,update]){
    assert.equal(await read(w,'/'),'First');
    assert.equal(await read(w,'/v02/'),'Second');
    assert.equal(await read(w,'/v02/read/0726.html'),'Leaf 726');
    assert.equal(await read(w,'/v02/'+src),'<TEI/>');
  }
  const menuStage=await load('nav-both/stage-update.mjs'),menu=await load('nav-both/read-only.mjs');
  await upload(menuStage,'nav-both');
  assert.equal(await read(menuStage,'/'),'First');
  assert.equal(await read(menu,'/'),shell);
  assert.equal(await read(menu,'/index.html'),shell);
  assert.equal(await read(menu,'/'+last),empty);
  assert.equal((await req(menu,'/v02/first/'+last)).status,404);
  assert.equal(JSON.parse(await read(menu,'/manifest.json')).revision,revision);
  assert.equal(await read(menu,'/v02/'),'Second');
  assert.equal((await req(menu,'/v02/first/index.html')).status,404);
  assert.equal((await req(menu,'/stage')).status,404);
  assert.equal((await req(menu,'/')).status,200);
  assert.equal((await req(menu,'/',null,'')).status,403);
  const thirdFiles={...files,'index.html':'Third'};
  for(let n=727;n<=1294;n++)thirdFiles['read/'+String(n).padStart(4,'0')+'.html']='Leaf '+n;
  const sums={};
  for(const [k,value] of Object.entries(thirdFiles)){write(tmp('third',k),value);sums[k]=checksum(value)}
  write(tmp('third','manifest.json'),JSON.stringify({sourceCommit:'22bbdbc5c37bc35fce687d6679db68ceb6ab2670',sha256:sums}));
  const secondReceipt=require('../docs/edition/volume-02-review-2.json');
  const secondMenu='Second /v03/',firstMenu=shell+' /v03/';
  write(tmp('prev','index.html'),secondMenu);
  write(tmp('prev','manifest.json'),JSON.stringify({sourceCommit:commit,revision:secondReceipt.revision,sha256:{'index.html':checksum(secondMenu)}}));
  write(tmp('nav','index.html'),firstMenu);
  write(tmp('nav','manifest.json'),JSON.stringify({revision,sourceCommit,sha256:{'index.html':checksum(firstMenu),[last]:checksum(empty)}}));
  run('hosting/add-volume.py','--volume','3','--site',tmp('third'),'--first-site',tmp('nav'),
      '--second-site',tmp('prev'),'--first-data-prefix',revision.slice(0,20),'--out',tmp('three'));
  for(const name of ['stage-update','read-only']){
    const previous=fs.readFileSync(tmp('nav-both','read-only.mjs'),'utf8');
    const frag=fs.readFileSync(tmp('three',name+'.fragment'),'utf8');
    write(tmp(name+'-three.mjs'),previous.replace('export default {',()=>frag));
  }
  const temp=await load('stage-update-three.mjs'),trio=await load('read-only-three.mjs');
  assert.equal((await req(temp,'/_import')).status,404);
  assert.equal(await read(temp,'/v02/'),'Second');
  assert.equal(await read(temp,'/'),shell);
  await upload(temp,'three');
  for(const route of ['/','/v02/','/v03/','/media/v03/1294/full.jpg'])
    for(const jwt of [other,''])assert.equal((await req(trio,route,null,jwt)).status,403);
  for(const route of ['/v03/first/index.html','/v03/second/index.html','/media/v03/1295/full.jpg','/_import','/stage'])
    assert.equal((await req(trio,route)).status,404,route);
  assert.equal(await read(trio,'/'),firstMenu);
  assert.equal(await read(trio,'/v02/'),secondMenu);
  assert.equal(await read(trio,'/v03/'),'Third');
  assert.equal(await read(trio,'/v02/read/0726.html'),'Leaf 726');
  assert.equal(await read(trio,'/v03/read/1294.html'),'Leaf 1294');
  assert.equal(await read(trio,'/v03/'+src),'<TEI/>');
  assert.equal((await req(trio,'/media/v03/1294/reading.webp')).headers.get('Location'),'/media/v03/1294/full.jpg');
  const key3='calov/'+require('../editions/calov-systema/v03/intake.json').mets_sha256+'/v03/1294/full.jpg';
  store.set(key3,{size:4,data:Buffer.from('last'),httpEtag:'"test"'});
  assert.equal(await (await req(trio,'/media/v03/1294/full.jpg')).text(),'last');
  assert.equal(imageGets,1);
  console.log('Verified all three menus, earlier and new assets, private media and closed transfer routes.');
  console.log('Verified protected two-volume routing, original recovery, scoped staging, update continuity and rollback paths.');
}
check().finally(()=>fs.rmSync(dir,{recursive:true,force:true})).catch(e=>{console.error(e);process.exitCode=1});
