// Calov is one edition spanning every mounted volume. Its authorization
// boundary is a dedicated Access application and a private, edition-local team.
// Never accept a client-selected edition, host, audience, role or acting account.
const teamKey='calov/editor/team-v1.json';
const customCalovHost='calov.editions.wls.edu';
function mailbox(value){
  if(typeof value!=='string'||value.length>254)return '';
  const s=value.trim().toLowerCase();
  const parts=s.split('@');
  if(parts.length!==2||parts[0].length>64||!/^[a-z0-9_+'%-]+(?:[.][a-z0-9_+'%-]+)*$/.test(parts[0]))return '';
  const labels=parts[1].split('.');
  return labels.length>1&&labels.every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))?s:'';
}
async function editorIdentity(request,audience){
  // The original media Worker pins allowed() to one address. For the editor
  // alone, compare to the candidate and then require a separate team lookup.
  // The candidate is untrusted until the same assertion passes allowed().
  const token=request.headers.get('Cf-Access-Jwt-Assertion');
  if(!token||token.length>16384)return '';
  const raw=JSON.parse(utf8.decode(decode(token.split('.')[1]))).email;
  const email=mailbox(raw);
  if(!email||raw.toLowerCase()!==email)return '';
  return await allowed(request,{...settings,ACCESS_AUD:audience,REVIEW_EMAIL:email})?email:'';
}
async function roster(bucket){
  const state=await prior(bucket,teamKey);
  if(!state.etag)state.value={edition:'calov',members:[],updated:''};
  const v=state.value;
  if(v?.edition!=='calov'||!Array.isArray(v.members)||
     v.members.some(m=>!m?.email||m.email!==mailbox(m.email)||!['editor','publisher'].includes(m.role))||
     new Set(v.members.map(m=>m.email)).size!==v.members.length)throw Error('Invalid team');
  return state;
}
async function roleFor(bucket,email){
  const admin=mailbox(settings.REVIEW_EMAIL);
  if(!admin||!email)return null;
  if(email===admin)return 'admin';
  return (await roster(bucket)).value.members.find(member=>member.email===email)?.role||null;
}
async function team(bucket,actor,input){
  const state=await roster(bucket);
  const value=state.value;
  let version=state.etag;
  if(input){
    if(input.version!==version)return problem(409,'The team changed. Refresh before editing access.');
    const email=mailbox(input.email);
    if(!email||email===actor||!['grant','remove'].includes(input.action)||
        (input.action==='grant'&&!['editor','publisher'].includes(input.role)))
      return problem(400,'Choose a valid individual address and role. The administrator is fixed.');
    const index=value.members.findIndex(m=>m.email===email);
    const prev=value.members[index]?.role||'';
    if(input.action==='remove'&&index<0)return problem(409,'This person has already been removed.');
    if(index>=0)value.members.splice(index,1);
    if(input.action==='grant')value.members.push({email,role:input.role});
    value.members.sort((a,b)=>a.email.localeCompare(b.email));
    value.updated=nowISO();
    value.change={actor,email,from:prev,to:input.action==='grant'?input.role:''};
    value.revision=crypto.randomUUID();
    const saved=await revise(bucket,teamKey,version,value);
    if(!saved)return problem(409,'Another team update was saved first. Refresh and try again.');
    version=saved.etag;
  }
  const book=await journal(bucket),submissions=[];
  for(const email of draftOwners(book)){
    const d=draftSummary(book,email);
    if(d.pending||d.submitted)submissions.push({email,...d});
  }
  submissions.sort((a,b)=>Number(b.pending)-Number(a.pending)||a.submitted.localeCompare(b.submitted));
  const policy=settings.EDITOR_POLICY_URL;
  const policyURL=/^https:\/\/dash\.cloudflare\.com\/[a-f0-9]{32}\/one\/access-controls\/policies\/[a-f0-9-]{36}\/edit$/.test(policy)?policy:'';
  return jsonResponse({version,email:actor,members:value.members,submissions,policyURL});
}
async function withAccount(response,account){
  if(!response.ok)return response;
  return jsonResponse({...await response.json(),...account});
}
async function submitDraft(env,actor,input){
  const bucket=env.SCANS,book=await journal(bucket),d=await draftFor(bucket,book,actor);
  const current=(await live(bucket)).value;
  if(!d||d.pending||d.submitted||d.release!==editionKey||d.version!==input.version||
      d.base!==input.base||d.base!==current.version||Object.keys(input).length!==2)return editionConflict();
  d.submitted=nowISO();
  await setDraft(bucket,book,actor,d);
  if(!await record(bucket,book,actor,'Submitted for review',differences(d.baseSource,d.source),
    {draft:d.version,from:d.base,to:d.target}))return editionConflict();
  return draftView(env,actor,book,current,d);
}
// Review one complete draft. The administrator can never approve a newer
// version with an older preview, nor read another person's unsubmitted work.
async function reviewDraft(env,actor,input){
  const bucket=env.SCANS,owner=mailbox(input.email),book=await journal(bucket);
  if(!owner||!['inspect','return','publish'].includes(input.action)||Object.keys(input).length!==4)
    return problem(400,'Select a submitted draft.');
  const d=await draftFor(bucket,book,owner);
  if(!d||(!d.pending&&!d.submitted)||d.version!==input.version||d.base!==input.base)return editionConflict();
  const active=!!(await roleFor(bucket,owner));
  if(input.action==='inspect'){
    const current=(await live(bucket)).value;
    const changes=differences(d.baseSource,d.source).map(id=>{
      const old=d.baseSource.changes.find(c=>c.passage===id),next=d.source.changes.find(c=>c.passage===id);
      const c=next||old;
      return {passage:id,volume:c.volume,leaf:c.leaf,
        latin:[old?.latin??c.baseLatin,next?.latin??c.baseLatin],
        english:[old?.english??c.baseEnglish,next?.english??c.baseEnglish]};
    });
    const stale=d.release!==editionKey||(d.base!==current.version&&!(d.pending&&d.target===current.version));
    return jsonResponse({changes,stale,active,pending:!!d.pending,submitted:d.submitted||''});
  }
  if(input.action==='return'){
    if(d.pending)return editionConflict();
    delete d.submitted;
    d.version=crypto.randomUUID();
    await setDraft(bucket,book,owner,d);
    if(!await record(bucket,book,actor,'Returned for revision',differences(d.baseSource,d.source),
       {owner,draft:input.version}))return editionConflict();
    return jsonResponse({returned:true});
  }
  if(!d.pending&&!active)return problem(409,'This editor has been removed. Return this draft for revision.');
  return publish(env,actor,{version:d.version,base:d.base},owner);
}
