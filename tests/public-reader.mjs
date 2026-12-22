// Run with node tests/public-reader.mjs. No live objects or accounts are used.
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';

const read=name=>readFileSync(new URL('../hosting/'+name,import.meta.url),'utf8');
const origin='https://reader.example.org';
const volumes=[1,2,3].map(volume=>({
  volume,base:(volume===1?'':'/v0'+volume)+'/data/'+String(volume).repeat(20)+'/'
}));
const directory={},pieces=[];
let offset=0;
function add(path,value=path){
  const part=gzipSync(value);
  directory[path]=[offset,part.length];
  offset+=part.length;
  pieces.push(part);
}
const reading={source:{format:1,changes:[]},compiled:[]};
add('@edition',JSON.stringify(reading));
for(const v of volumes){
  const prefix=v.volume===1?'/':'/v0'+v.volume+'/';
  for(const name of ['index.html','manifest.json','read/0001.html'])add(prefix+name);
  for(const name of ['authorities.json','report.json','part-0.json','source.xml','translation.en.xml'])add(v.base+name);
}
// Include private and obsolete entries deliberately. Directory membership is insufficient.
const privateFiles=['/editor/index.html','/editor/queue.json','/editor/text/index.html','/editor/catalog.json'];
const hidden=['/internal/queue.json','/private/index.html','/@evidence','/data/obsolete/part-0.json',
  volumes[0].base+'draft.json','/v04/index.html','/v02/editor/index.html'];
for(const name of [...privateFiles,...hidden])add(name,'private');
const packet=Buffer.concat(pieces);
const auth=read('worker.mjs').split('export default {')[0];
const assets=read('dashboard.mjs').split('// BEGIN LIMITED STAGING')[0]
  .replace('/* SETTINGS */{}',JSON.stringify({REVIEW_HOST:'reader.example.org'}))
  .replace('/* DIRECTORY */{}',JSON.stringify(directory))
  .replace('/* CHUNK */0',String(packet.length))
  .replace('/* PACKETS */[]',JSON.stringify([['test',packet.length]]));
const editor=read('editor.mjs').replace('/* VOLUMES */[]',JSON.stringify(volumes)).replace("/* BUILD */''","'test'");
const script=auth+assets+read('team.mjs')+editor+'\nexport default serve;';
const {default:serve}=await import('data:text/javascript;base64,'+Buffer.from(script).toString('base64'));

const releases=[
  [read('import_scans.py').match(/METS = "([a-f0-9]{64})"/)[1],1346,'787615269'],
  [read('add-volume.py').match(/METS = '([a-f0-9]{64})'/)[1],726,'787619213'],
  [read('add-volume.py').match(/release='([a-f0-9]{64})'/)[1],1294,'787620203']
];
const keys=new Map(),calls=[];
for(const [i,[release,last]] of releases.entries()){
  for(const seq of [1,last])keys.set('calov/'+release+'/v0'+(i+1)+'/'+String(seq).padStart(4,'0')+'/full.jpg','scan-'+i+'-'+seq);
  keys.set('calov/'+release+'/v0'+(i+1)+'/0001/reading.webp','webp-'+i);
}
function lookup(key,head,range){
  calls.push(key);
  if(key==='calov/site/sha256/test'){
    const {offset,length}=range;
    return {size:packet.length,body:new Response(packet.subarray(offset,offset+length)).body};
  }
  if(!keys.has(key))return null;
  const bytes=keys.get(key);
  return {size:bytes.length,httpEtag:'"test"',body:head?null:bytes};
}
const SCANS={head:key=>lookup(key,true),get:(key,options)=>lookup(key,false,options?.range)};
const request=(path,method='GET',host=origin)=>serve(new Request(host+path,{method}),{SCANS});
for(const path of [...privateFiles,'/editor','/editor/','/editor/draft','/editor/audit','/editor/setup',
  '/editor/team','/editor/team/','/editor/review','/editor/submit','/editor/setup/return','/editor/decisions','/editor/publish','/editor/text/']){
  for(const method of ['GET','HEAD','POST'])assert.equal((await request(path,method)).status,403,path);
}
for(const path of [...hidden,'/private','/stage','/_import','/media/','/media/v04/0001/full.jpg','/media/v01/0000/full.jpg',
  '/media/v01/1347/full.jpg','/media/v02/0727/full.jpg','/media/v03/1295/full.jpg','/media/v02/0001/journal.json']){
  assert.equal((await request(path)).status,404,path);
}
for(const path of ['/','/edition.json','/media/v01/0001/full.jpg']){
  for(const method of ['POST','PUT','DELETE'])assert.equal((await request(path,method)).status,405,path);
  for(const host of ['http://reader.example.org','https://preview.example.org'])
    assert.equal((await request(path,'GET',host)).status,403,path);
}
assert.deepEqual(calls,[]);
assert.deepEqual(await (await request('/edition.json')).json(),reading);
assert.equal((await request('/edition.json','HEAD')).body,null);
for(const path of ['/v02','/v03']){
  const r=await request(path+'?page=1');
  assert.equal(r.status,307);
  assert.equal(r.headers.get('Location'),path+'/?page=1');
}
for(const path of Object.keys(directory).filter(p=>p.startsWith('/')&&!hidden.includes(p)&&!privateFiles.includes(p))){
  const r=await request(path);
  assert.equal(r.status,200,path);
  assert.equal(gunzipSync(Buffer.from(await r.arrayBuffer())).toString(),path);
  assert.equal((await request(path,'HEAD')).body,null);
  if(path.endsWith('/index.html'))assert.equal((await request(path.slice(0,-10))).status,200);
}
for(const [i,[,last,ppn]] of releases.entries()){
  const dir='/media/v0'+(i+1)+'/',base=dir+String(last).padStart(4,'0')+'/';
  const r=await request(dir+'0001/reading.webp');
  assert.equal(r.headers.get('Content-Type'),'image/webp');
  assert.equal(await r.text(),'webp-'+i);
  assert.equal((await request(dir+'0002/full.jpg')).status,404);
  for(const method of ['GET','HEAD']){
    const redirect=await request(base+'reading.webp',method);
    assert.equal(redirect.status,307);
    assert.equal(redirect.headers.get('Location'),base+'full.jpg');
    const image=await request(base+'full.jpg',method);
    assert.equal(image.status,200);
    assert.equal(image.headers.get('Content-Type'),'image/jpeg');
    assert.ok(image.headers.get('Link').includes('https://resolver.sub.uni-goettingen.de/purl?PPN'+ppn+'>'));
    assert.ok(image.headers.get('Link').includes('8 TH TH I, 476/39:'+(i+1)));
    if(method==='GET')assert.equal(await image.text(),'scan-'+i+'-'+last);
    else assert.equal(image.body,null);
  }
}
assert.ok(!calls.some(key=>key.startsWith('calov/editor/')));
console.log('Public reader, bounded facsimiles, source links and anonymous editor denial passed.');
