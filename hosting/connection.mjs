// Only the already verified Library administrator may use this setup flow.
// Registration and installation are separate. No app key ever enters the DOM.
const connectionKey='calov/editor/connection-v1.json';
const setupStateKey='calov/editor/setup-state.json';
const wrapOK=env=>typeof env.CALOV_APP_WRAP==='string'&&/^[a-f0-9]{64}$/.test(env.CALOV_APP_WRAP);
async function wrapCredential(env,record,encrypt){
  if(!wrapOK(env))throw Error('Missing Worker secret');
  const raw=Uint8Array.from(env.CALOV_APP_WRAP.match(/../g),n=>parseInt(n,16));
  const mode=encrypt?'encrypt':'decrypt';
  const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,[mode]);
  const iv=encrypt?crypto.getRandomValues(new Uint8Array(12)):decode(record.iv);
  const data=encrypt?appEncode.encode(JSON.stringify(record)):decode(record.payload);
  const opts={name:'AES-GCM',iv,additionalData:appEncode.encode(settings.REVIEW_HOST+connectionKey)};
  const output=new Uint8Array(await crypto.subtle[mode](opts,key,data));
  if(!encrypt)return JSON.parse(utf8.decode(output));
  return {iv:appB64URL(iv),payload:appB64URL(output)};
}
async function installation(env){
  const config=await prior(env.SCANS,connectionKey);
  if(!config.value)return null;
  return {app:await wrapCredential(env,config.value,false),config};
}
function setupPage(content,status=200){
  const csp="default-src 'none'; frame-ancestors 'none'; base-uri 'none'; style-src 'unsafe-inline'; form-action 'self' https://github.com";
  const html=`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="referrer" content="strict-origin"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Calov · Publishing connection</title>
<style>body{font:16px/1.6 system-ui;background:#f7f6f2;color:#042849;margin:9vh auto;max-width:39rem;padding:1.6rem;border-top:4px solid #e9ab26}h1{font:2.2rem Georgia}button,.button{font:inherit;border:0;border-radius:4px;padding:.6rem 1rem;background:#042849;color:white;text-decoration:none;cursor:pointer}a{color:#0e527c}small{letter-spacing:.1em}hr{margin:2rem 0;border:0;border-top:1px solid #c9cdd1}</style>
<small>WLS LIBRARY · CALOV · PRIVATE</small><h1>Publishing connection</h1>${content}
<hr><a href="/editor/">Editorial dashboard</a> · <a href="/editor/text/">Text corrections</a></html>`;
  const result=protect(new Response(html,{status,headers:{'Content-Type':'text/html; charset=utf-8',
    'Content-Security-Policy':csp,'X-Frame-Options':'DENY'}}));
  result.headers.set('Referrer-Policy','strict-origin');
  return result;
}
const setupBack=()=>protect(new Response(null,{status:303,headers:{Location:'/editor/setup'}}));
async function connection(req,url,env,actor){
  const bucket=env.SCANS,origin=url.origin,path=url.pathname;
  if(actor!==settings.REVIEW_EMAIL.toLowerCase())return empty(403);
  if(!wrapOK(env))return setupPage('<p>The production encryption secret is missing.</p>',503);
  const installed=await installation(env);
  const post=req.method==='POST';
  if(post&&(req.headers.get('Origin')!==origin||url.search||
    !req.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded')))return empty(403);
  if(path==='/editor/setup/return'){
    if(installed||post||req.method!=='GET')return setupBack();
    const challenge=await prior(bucket,setupStateKey);
    const supplied=url.searchParams.get('state'),code=url.searchParams.get('code');
    if(!supplied||!code||challenge.value?.actor!==actor||!(challenge.value?.until>Date.now())||
      challenge.value?.digest!==await readingDigest(supplied))return empty(403);
    if(!await bucket.put(setupStateKey,'{}',condition(challenge.etag)))return empty(409);
    try{
      const app=await appConvert(code);
      const sealed=await wrapCredential(env,app,true);
      if(!await bucket.put(connectionKey,JSON.stringify({...sealed,ready:false}),condition('')))return empty(409);
      return setupBack();
    }catch{
      return setupPage('<p>Registration did not finish. Check the app owner, permissions and registration in the Library account before retrying.</p>',502);
    }
  }
  if(path!=='/editor/setup')return empty(404);
  if(!installed){
    if(!post)return setupPage(`<p>Sign in to GitHub as <b>wlslibrary</b> before registering the private publishing app. It needs Contents read and write permission on <b>wlslibrary/calov</b> only.</p>
<form method="post" action="/editor/setup"><button>Prepare registration</button></form>`);
    const state=crypto.randomUUID()+'-'+crypto.randomUUID();
    const priorState=await prior(bucket,setupStateKey);
    const challenge={actor,digest:await readingDigest(state),until:Date.now()+1800000};
    if(!await bucket.put(setupStateKey,JSON.stringify(challenge),condition(priorState.etag)))return empty(409);
    const manifest={name:'WLS Calov Editions',url:origin+'/editor/',public:false,
      description:'Publish reviewed Calov reading corrections from the private WLS Library dashboard.',
      hook_attributes:{active:false,url:origin+'/editor/setup/inactive'},default_permissions:{contents:'write'},default_events:[],
      request_oauth_on_install:false,redirect_url:origin+'/editor/setup/return',setup_url:origin+'/editor/setup'};
    return setupPage(`<p>Register the app under <b>wlslibrary</b>. On installation, choose only the <b>calov</b> repository.</p>
<form method="post" action="https://github.com/settings/apps/new?state=${state}">
<input type="hidden" name="manifest" value='${JSON.stringify(manifest).replaceAll("'","&#39;")}'>
<button>Register private app on GitHub</button></form>`);
  }
  const {app,config}=installed;
  if(post){
    let remote;
    try{remote=await appRead(await appToken(app))}
    catch{return setupPage('<p>The app could not verify its installation and repository permissions. Check that only wlslibrary/calov is selected and Contents can be written.</p><a href="/editor/setup">Return to connection</a>',503)}
    const curr=await live(bucket);
    if(!sameReadings(remote.source,curr.value.source))return setupPage('<p>The repository and live reader differ. Check pending publications before reconfiguring.</p>',409);
    const updated={...config.value,ready:true,verified:new Date().toISOString()};
    if(!await bucket.put(connectionKey,JSON.stringify(updated),condition(config.etag)))return empty(409);
    return setupBack();
  }
  const label=config.value.ready?
    `<p><b>Publishing connected</b> · wlslibrary/calov</p><p>Contents write permission and the live corrections file were verified on ${config.value.verified}.</p>`:
    `<p>Private app registered. Select <b>Only select repositories</b>, then <b>wlslibrary/calov</b> on GitHub. Return here and verify the connection.</p><p><a class="button" href="https://github.com/apps/${app.slug}/installations/new">Install on GitHub</a></p>`;
  return setupPage(label+'<form method="post" action="/editor/setup"><button>Verify connection</button></form>');
}
