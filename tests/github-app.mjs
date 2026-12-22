// Offline test of the exact Worker client. All keys are transient. Every
// subrequest is intercepted and checked before a simulated response is sent.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateKeyPairSync,verify} from 'node:crypto';

const code=readFileSync(new URL('../hosting/github-app.mjs',import.meta.url),'utf8');
const api=await import('data:text/javascript;base64,'+
  Buffer.from(code+'\nexport {appConvert,appToken,appRead,appWrite};').toString('base64'));
const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const owner={id:119974987,login:'wlslibrary'};
const permissions={contents:'write',metadata:'read'};
const app={id:82,slug:'calov-test',client_id:'Iv1.test',owner:owner.login,
  pem:privateKey.export({type:'pkcs1',format:'pem'})};
const registration={...app,owner,permissions,events:[],client_secret:'unused',webhook_secret:'unused'};
const installation={id:13,app_id:app.id,account:owner,permissions,repository_selection:'selected'};
const repository={id:1502236079,full_name:'wlslibrary/calov'};
const token='test-token-length-is-variable.'+'a'.repeat(169);
const grant={token,permissions,repository_selection:'selected',repositories:[repository],
  expires_at:new Date(Date.now()+3600000).toISOString()};
const path='editions/calov-systema/corrections.json';
const project='/repos/wlslibrary/calov';
const endpoint=project+'/contents/'+path;
const exchange='1'.repeat(40);
const sha='a'.repeat(40),newSHA='b'.repeat(40),commit='c'.repeat(40);
const change={volume:2,leaf:1,passage:'cal-v2-a',baseLatin:'verbum',baseEnglish:'word',
  latin:'verbum',english:'λόγος — word'};
const source={format:1,changes:[change]};
const bytes=Buffer.from(JSON.stringify(source));
const original={type:'file',path,encoding:'base64',size:bytes.length,sha,
  content:bytes.toString('base64').replace(/.{60}/g,'$&\n')};
const queue=[];
let mismatch;
globalThis.fetch=async(url,init)=>{
  try{
    assert.equal(init.redirect,'manual');
    assert.equal(init.headers['Cache-Control'],'no-store');
    assert.equal(init.headers['X-GitHub-Api-Version'],'2026-03-10');
    assert.equal(init.headers.Accept,'application/vnd.github+json');
    assert.ok(init.headers['User-Agent']);
    const step=queue.shift();
    assert.ok(step,'Unexpected request');
    assert.equal(url,'https://api.github.com'+step.path);
    assert.equal(init.method,step.method);
    if(step.jwt){
      const match=/^Bearer ([\w-]+)\.([\w-]+)\.([\w-]+)$/.exec(init.headers.Authorization);
      assert.ok(match);
      const [,head,body,signature]=match;
      assert.equal(JSON.parse(Buffer.from(head,'base64url')).alg,'RS256');
      const payload=JSON.parse(Buffer.from(body,'base64url'));
      assert.equal(payload.iss,app.client_id);
      const now=Date.now()/1000;
      assert.ok(payload.iat<=now-59&&payload.iat>now-80);
      assert.ok(payload.exp>now&&payload.exp<now+600);
      assert.ok(verify('sha256',Buffer.from(head+'.'+body),publicKey,Buffer.from(signature,'base64url')));
    }else assert.equal(init.headers.Authorization,step.auth?'Bearer '+token:undefined);
    if(step.body)step.body(JSON.parse(init.body));
    else assert.equal(init.body,undefined);
    if(step.reject)return Promise.reject(Error(exchange));
    return Response.json(step.data,{status:step.status||200});
  }catch(error){mismatch=error;throw error;}
};
function check(){
  assert.ifError(mismatch);
  assert.equal(queue.length,0);
}
const conversion={method:'POST',path:'/app-manifests/'+exchange+'/conversions',status:201,data:registration};
const install={method:'GET',path:project+'/installation',jwt:true,data:installation};
const mint={method:'POST',path:'/app/installations/13/access_tokens',jwt:true,status:201,data:grant,
  body:payload=>assert.deepEqual(payload,{repository_ids:[repository.id],permissions:{contents:'write'}})};
const read={method:'GET',path:endpoint+'?ref=main',auth:true,data:original};
const reference=crypto.randomUUID();
const put=expected=>({method:'PUT',path:endpoint,auth:true,data:{content:{path,sha:newSHA},commit:{sha:commit}},
  body:payload=>{
    const {content,...publicFields}=payload;
    assert.deepEqual(publicFields,{branch:'main',sha,message:'Publish reviewed Calov text corrections\n\nCorrection-Ref: '+reference});
    const raw=Buffer.from(content,'base64');
    assert.ok(raw.length<=900000);
    assert.deepEqual(JSON.parse(raw),expected);
  }});
queue.push(conversion);
assert.deepEqual(await api.appConvert(exchange),app);
for(const delta of [{public:true},{visibility:'public'},{owner:{...owner,id:2}},
    {permissions:{...permissions,issues:'read'}},{events:['push']}]){
  queue.push({...conversion,data:{...registration,...delta}});
  await assert.rejects(api.appConvert(exchange));
}
await assert.rejects(api.appConvert('../'+exchange));
queue.push({...conversion,reject:true});
await assert.rejects(api.appConvert(exchange),e=>!e.message.includes(exchange));
check();
for(const type of ['pkcs1','pkcs8']){
  queue.push(install,mint);
  assert.equal(await api.appToken({...app,pem:privateKey.export({type,format:'pem'})}),token);
}
queue.push(install,{...mint,data:{...grant,repositories:undefined}},
  {method:'GET',path:'/installation/repositories?per_page=2',auth:true,
    data:{total_count:1,repositories:[repository]}});
assert.equal(await api.appToken(app),token);
await assert.rejects(api.appToken({...app,pem:'invalid'}));
for(const delta of [{app_id:77},{account:{...owner,login:'other'}},{repository_selection:'all'},
    {permissions:{...permissions,administration:'read'}},{suspended_at:'2026-06-01'}]){
  queue.push({...install,data:{...installation,...delta}});
  await assert.rejects(api.appToken(app));
}
for(const delta of [{repositories:[{...repository,id:1}]},{repositories:[repository,repository]},
    {permissions:{contents:'read'}},{permissions:{...permissions,workflows:'write'}},
    {expires_at:'1970-01-01T00:00:00Z'},{repository_selection:'all'}]){
  queue.push(install,{...mint,data:{...grant,...delta}});
  await assert.rejects(api.appToken(app));
}
check();
queue.push(read);
assert.deepEqual(await api.appRead(token),{sha,source});
for(const delta of [{size:900001},{encoding:'none'},{path:'bad'},{content:''},{sha:'bad'}]){
  queue.push({...read,data:{...original,...delta}});
  await assert.rejects(api.appRead(token));
}
queue.push({...read,status:307,data:{message:token}});
await assert.rejects(api.appRead(token),e=>!e.message.includes(token));
queue.push(put(source));
assert.deepEqual(await api.appWrite(token,sha,source,reference),{sha:newSHA,commit});
queue.push({...put(source),status:409,data:{message:token}});
await assert.rejects(api.appWrite(token,sha,source,reference),e=>e.status===409&&!e.message.includes(token));
await assert.rejects(api.appWrite(token,'bad',source,reference));
await assert.rejects(api.appWrite(token,sha,source,'person@example.org'));
await assert.rejects(api.appWrite(token,sha,source));
await assert.rejects(api.appWrite(token,sha,{...source,editor:'private'},reference));
await assert.rejects(api.appWrite(token,sha,{format:1,changes:[{...change,note:'private'}]},reference));
const many={format:1,changes:Array.from({length:30},(_,i)=>({...change,
  passage:'cal-v2-'+i,baseLatin:'a'.repeat(14920),latin:'b'+'a'.repeat(14919)}))};
assert.ok(Buffer.byteLength(JSON.stringify(many))<=900000&&Buffer.byteLength(JSON.stringify(many,null,2))>900000);
queue.push(put(many));
assert.deepEqual(await api.appWrite(token,sha,many,reference),{sha:newSHA,commit});
many.changes.push(many.changes[0]);
await assert.rejects(api.appWrite(token,sha,many,reference));
check();
console.log('Passed offline app registration, both PEM formats, grant restrictions, private field rejection and optimistic writes.');
