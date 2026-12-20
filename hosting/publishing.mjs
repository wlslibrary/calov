// One private journal. A conditional write records each transition and the
// corresponding audit entry together. Published reading data has a separate key.
const journalKey='calov/editor/journal-v1.json';
const auditKey=cursor=>'calov/editor/audit/'+cursor+'.json';
const nowISO=()=>new Date().toISOString();
const editionConflict=()=>problem(409,'The reader or draft changed. Refresh and compare the latest versions.');
const upstreamConflict=()=>problem(409,'The source changed independently. Ask the administrator to reconcile it before retrying.');
const rowText=c=>JSON.stringify([c.volume,c.leaf,c.passage,c.baseLatin,c.baseEnglish,c.latin,c.english]);
function differences(left,right){
  const rows=source=>new Map(source.changes.map(c=>[c.passage,rowText(c)]));
  const a=rows(left),b=rows(right);
  return [...new Set([...a.keys(),...b.keys()])].filter(id=>a.get(id)!==b.get(id));
}
function sameReadings(a,b){
  return a?.format===1&&Array.isArray(a.changes)&&Object.keys(a).length===2&&
    a.changes.length===b.changes.length&&a.changes.every(c=>c&&Object.keys(c).length===7)&&
    !differences(a,b).length;
}
async function journal(bucket){
  const stored=await prior(bucket,journalKey);
  stored.value??={items:[],cursor:'',draft:null};
  return stored;
}
async function audit(bucket,url){
  const cursor=url.searchParams.get('cursor')||'';
  if(cursor&&!/^[a-f0-9]{64}$/.test(cursor))return empty(400);
  const page=cursor?await prior(bucket,auditKey(cursor)):await journal(bucket);
  if(!page.value)return empty(404);
  const {items,cursor:next}=page.value;
  return jsonResponse({items,cursor:next});
}
async function record(bucket,book,actor,action,passages,detail={}){
  const data=book.value;
  // Respect R2's one-write-per-second limit on the journal key even when
  // the source API responds very quickly. CAS still arbitrates two tabs.
  if(data.items.length&&typeof scheduler!=='undefined'&&scheduler.wait){
    const pause=1100-(Date.now()-Date.parse(data.items[0].time));
    if(pause>0)await scheduler.wait(Math.min(pause,1100));
  }
  if(data.items.length>=30){
    const page=JSON.stringify({items:data.items,cursor:data.cursor});
    data.cursor=await readingDigest(page);
    await bucket.put(auditKey(data.cursor),page,condition(''));
    data.items=[];
  }
  data.items.unshift({actor,time:nowISO(),action,passages,...detail});
  // A failed conditional write never becomes part of the visible journal.
  const saved=await revise(bucket,journalKey,book.etag,data);
  if(!saved)return false;
  book.etag=saved.etag;
  return true;
}
async function draftView(env,actor,book,current){
  const d=book.value.draft;
  const ready=wrapOK(env)&&!!(await prior(env.SCANS,connectionKey)).value?.ready;
  const shared={ready,version:'',base:current.version,source:current.source,saved:'',pending:false};
  if(!d)return jsonResponse(shared);
  if(d.actor!==actor)return problem(409,'A different editor has work in progress. Ask the administrator to reconcile the draft.');
  const {version,base,source,baseSource,saved,pending}=d;
  return jsonResponse({ready,version,base:d.release===editionKey?base:'previous-release-'+base,source,baseSource,saved,pending:!!pending});
}
async function rebuild(bucket,source,current){
  return compileReadings(source,volumes,async path=>(await unpack(bucket,path)).json(),current);
}
async function drafts(env,actor,input){
  const bucket=env.SCANS,book=await journal(bucket),d=book.value.draft;
  const current=(await live(bucket)).value;
  if(!input)return draftView(env,actor,book,current);
  if(input.version!==(d?.version||'')||input.base!==current.version||d?.pending||
     (d&&d.actor!==actor))return editionConflict();
  const {source}=input;
  let checked;
  try{checked=await rebuild(bucket,source,current)}
  catch{return problem(422,'One or more corrections failed validation. Check the passage, marked references and batch limits.')}
  const ids=differences(d?.source||current.source,source);
  const clear=sameReadings(source,current.source);
  const version=crypto.randomUUID();
  book.value.draft=clear?null:{actor,source,base:current.version,baseSource:current.source,
    release:editionKey,version,saved:nowISO(),target:checked.version};
  if(!await record(bucket,book,actor,clear?'Cleared draft':'Saved draft',ids,
    {draft:version,from:d?.target||current.version,to:checked.version}))return editionConflict();
  return draftView(env,actor,book,current);
}
async function publish(env,actor,input){
  const bucket=env.SCANS,book=await journal(bucket),d=book.value.draft;
  if(!d||d.actor!==actor||d.release!==editionKey||d.version!==input.version||
      d.base!==input.base||Object.keys(input).length!==2)return editionConflict();
  const current=await live(bucket),alreadyLive=current.value.version===d.target;
  if(current.value.version!==d.base&&!(d.pending&&alreadyLive))return editionConflict();
  let next;
  try{next=await rebuild(bucket,d.source,current.value)}
  catch{return problem(422,'The saved changes no longer pass validation. Check the reading edition.')}
  if(next.version!==d.target)return editionConflict();
  const ids=differences(d.baseSource,d.source);
  if(!ids.length)return problem(409,'Nothing to publish.');
  const connection=await installation(env);
  if(!connection?.config.value.ready)return problem(503,'Publishing has not been connected. Your draft is saved.');
  const meta={draft:d.version,from:d.base,to:d.target};
  try{
    const token=await appToken(connection.app);
    let remote=await appRead(token);
    // Lock the exact already-reviewed draft before any public write. During
    // recovery, accept only the original source or this precise target.
    if(!d.pending){
      if(!sameReadings(remote.source,d.baseSource))return upstreamConflict();
      d.pending={sha:remote.sha};
      if(!await record(bucket,book,actor,'Started publication',ids,meta))return editionConflict();
    }
    if(!d.pending.blob){
      if(!sameReadings(remote.source,d.source)){
        if(d.pending.sha!==remote.sha||!sameReadings(remote.source,d.baseSource))return upstreamConflict();
        const result=await appWrite(token,remote.sha,d.source);
        d.pending.commit=result.commit;
        d.pending.blob=result.sha;
      }else{
        // A previous request may have lost the successful PUT response.
        d.pending.blob=remote.sha;
      }
      if(!await record(bucket,book,actor,'Committed corrections',ids,
          {...meta,commit:d.pending.commit,blob:d.pending.blob}))return editionConflict();
    }
    remote=await appRead(token);
    if(remote.sha!==d.pending.blob||!sameReadings(remote.source,d.source))return upstreamConflict();
    next.github=remote.sha;
    if(!alreadyLive&&!await revise(bucket,editionKey,current.etag,next))return editionConflict();
    book.value.draft=null;
    if(!await record(bucket,book,actor,'Published',ids,
       {...meta,commit:d.pending.commit,blob:d.pending.blob}))return editionConflict();
    return jsonResponse(next);
  }catch(error){
    if(error.status===409)return upstreamConflict();
    return problem(503,'Publication could not be confirmed. Refresh and resume the saved draft. The same change will not be committed twice.');
  }
}
