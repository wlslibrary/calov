// Included in the private Worker. No client-provided URL, account, branch,
// author, commit message or file path is accepted by the publishing client.
const appRepo='/repos/wlslibrary/calov';
const appRepoId=1502236079;
const appFile='editions/calov-systema/corrections.json';
const appPath=appRepo+'/contents/'+appFile;
const appSHA=/^[a-f0-9]{40}$/;
const appEncode=new TextEncoder();

function appCheck(ok){
  if(!ok)throw Error('Publishing connection unavailable.');
}
function appOwner(account){
  return account?.id===119974987&&account.login==='wlslibrary';
}
function appScope(p){
  return p?.contents==='write'&&Object.entries(p).every(([key,value])=>
    key==='contents'||(key==='metadata'&&value==='read')||value==='none');
}
async function appCall(method,path,bearer,data){
  const headers={'User-Agent':'WLS-Calov-Edition','Accept':'application/vnd.github+json',
    'X-GitHub-Api-Version':'2026-03-10','Cache-Control':'no-store'};
  if(bearer)headers.Authorization='Bearer '+bearer;
  if(data)headers['Content-Type']='application/json';
  // Never follow a redirect with credentials or propagate an upstream URL,
  // exception, response body or installation token in a public error.
  let res;
  try{
    res=await fetch('https://api.github.com'+path,{
      method,headers,redirect:'manual',body:data?JSON.stringify(data):undefined
    });
    if(res.ok)return await res.json();
  }catch{}
  if(method==='PUT'&&res?.status===409){
    throw Object.assign(Error('The source has changed. Recheck the publication.'),{status:409});
  }
  throw Error('Publishing connection unavailable.');
}
async function appConvert(code){
  appCheck(typeof code==='string'&&/^[A-Za-z0-9_-]{16,256}$/.test(code));
  const r=await appCall('POST','/app-manifests/'+code+'/conversions');
  // Registration sets public:false in the manifest. The conversions API
  // does not consistently return visibility. Reject any contrary signal.
  appCheck(appOwner(r?.owner)&&appScope(r.permissions)&&
    (r.public===undefined||r.public===false)&&(!r.visibility||r.visibility==='private')&&
    Array.isArray(r.events)&&r.events.length===0);
  const {id,client_id,pem,slug}=r;
  appCheck(Number.isSafeInteger(id)&&id>0&&typeof client_id==='string'&&client_id&&
    typeof slug==='string'&&/^[a-z0-9-]+$/.test(slug)&&typeof pem==='string'&&pem);
  return {id,client_id,pem,slug,owner:r.owner.login};
}
function appBase64(bytes){
  let binary='';
  for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(binary);
}
function appB64URL(bytes){
  return appBase64(bytes).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
async function appAssertion(app){
  const match=/^-----BEGIN (RSA )?PRIVATE KEY-----([A-Za-z0-9+/=\s]+)-----END \1PRIVATE KEY-----$/.exec(app.pem.trim());
  appCheck(match&&match[2].length<16384);
  let der=Uint8Array.from(atob(match[2].replace(/\s/g,'')),c=>c.charCodeAt(0));
  if(match[1]){
    // WebCrypto imports PKCS#8. Keep the PKCS#1 bytes opaque inside a
    // PrivateKeyInfo sequence with version 0 and rsaEncryption identifier.
    const wrap=(tag,bytes)=>[tag,0x82,bytes.length>>8,bytes.length&255,...bytes];
    appCheck(der.length>=256);
    der=new Uint8Array(wrap(0x30,[2,1,0,48,13,6,9,42,134,72,134,247,13,1,1,1,5,0,...wrap(4,der)]));
  }
  const alg={name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'};
  const key=await crypto.subtle.importKey('pkcs8',der,alg,false,['sign']);
  const now=Math.floor(Date.now()/1000);
  const segment=o=>appB64URL(appEncode.encode(JSON.stringify(o)));
  const body=segment({alg:'RS256',typ:'JWT'})+'.'+segment({iat:now-60,exp:now+300,iss:app.client_id});
  return body+'.'+appB64URL(new Uint8Array(await crypto.subtle.sign(alg,key,appEncode.encode(body))));
}
async function appToken(app){
  appCheck(app?.owner==='wlslibrary'&&Number.isSafeInteger(app.id)&&app.id>0&&
    typeof app.client_id==='string'&&app.client_id);
  const jwt=await appAssertion(app).catch(()=>null);
  appCheck(jwt);
  const inst=await appCall('GET',appRepo+'/installation',jwt);
  appCheck(appOwner(inst?.account)&&inst.app_id===app.id&&Number.isSafeInteger(inst.id)&&inst.id>0&&
    !inst.suspended_at&&inst.repository_selection==='selected'&&appScope(inst.permissions));
  const grant=await appCall('POST','/app/installations/'+inst.id+'/access_tokens',jwt,
    {repository_ids:[appRepoId],permissions:{contents:'write'}});
  appCheck(typeof grant?.token==='string'&&grant.token&&Date.parse(grant.expires_at)>Date.now()&&
    appScope(grant.permissions)&&(!grant.repository_selection||grant.repository_selection==='selected'));
  let repos=grant.repositories;
  if(!repos){
    const list=await appCall('GET','/installation/repositories?per_page=2',grant.token);
    appCheck(list?.total_count===1);
    repos=list.repositories;
  }
  appCheck(Array.isArray(repos)&&repos.length===1&&repos[0]?.id===appRepoId&&
    repos[0].full_name==='wlslibrary/calov');
  return grant.token;
}
async function appRead(token){
  appCheck(typeof token==='string'&&token);
  const file=await appCall('GET',appPath+'?ref=main',token);
  appCheck(file?.path===appFile&&file.type==='file'&&file.encoding==='base64'&&
    Number.isSafeInteger(file.size)&&file.size>0&&file.size<=900000&&appSHA.test(file.sha));
  try{
    const bytes=Uint8Array.from(atob(file.content.replace(/\s/g,'')),c=>c.charCodeAt(0));
    appCheck(bytes.length===file.size);
    const source=JSON.parse(new TextDecoder('utf-8',{fatal:true,ignoreBOM:false}).decode(bytes));
    appCheck(source?.format===1&&Array.isArray(source.changes));
    return {sha:file.sha,source};
  }catch{throw Error('Cannot read the published corrections.')}
}
async function appWrite(token,sha,source,reference){
  // Only the random, server-issued draft reference is shared with GitHub.
  appCheck(typeof reference==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(reference));
  appCheck(typeof token==='string'&&token&&typeof sha==='string'&&appSHA.test(sha));
  // compileReadings has validated the edition. Enforce the public schema
  // at the network boundary too so private review fields cannot be included.
  const fields=['passage','baseLatin','baseEnglish','latin','english'];
  appCheck(source?.format===1&&Object.keys(source).length===2&&Array.isArray(source.changes)&&
    source.changes.length<=300&&source.changes.every(c=>c&&Object.keys(c).length===7&&
      Number.isSafeInteger(c.volume)&&Number.isSafeInteger(c.leaf)&&fields.every(k=>typeof c[k]==='string')));
  let bytes=appEncode.encode(JSON.stringify(source,null,2)+'\n');
  if(bytes.length>900000)bytes=appEncode.encode(JSON.stringify(source));
  appCheck(bytes.length<=900000);
  // Omitting author/committer uses GitHub's app installation identity.
  const result=await appCall('PUT',appPath,token,{branch:'main',sha,
    message:'Publish reviewed Calov text corrections\n\nCorrection-Ref: '+reference,content:appBase64(bytes)});
  appCheck(result?.content?.path===appFile&&appSHA.test(result.content.sha)&&appSHA.test(result.commit?.sha));
  return {sha:result.content.sha,commit:result.commit.sha};
}
