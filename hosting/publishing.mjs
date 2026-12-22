// The conditional journal swap selects an immutable draft for each editor
// and records the corresponding audit event. The reader has a separate key.
const journalKey='calov/editor/journal-v1.json';
const auditKey=cursor=>'calov/editor/audit/'+cursor+'.json';
const draftKey=ref=>'calov/editor/drafts/'+ref+'.json';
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
  stored.value.drafts??={};
  return stored;
}
// Retain the existing inline draft (including an interrupted publication)
// until that editor's next successful transition. Never assign it by default.
function draftOwners(book){
  const {draft,drafts}=book.value;
  return [...Object.keys(drafts),...(draft?[draft.actor]:[])];
}
function draftMetadata(d){
  const {version,saved,base,release,target}=d;
  return {version,saved,base,release,target,pending:!!d.pending,submitted:d.submitted||''};
}
function draftSummary(book,owner){
  const {draft,drafts}=book.value;
  const d=draft?.actor===owner?draft:Object.hasOwn(drafts,owner)?drafts[owner]:null;
  return d?draftMetadata(d):null;
}
function publishingOwner(book){
  const pending=draftOwners(book).filter(owner=>draftSummary(book,owner).pending);
  if(pending.length>1)throw Error('Inconsistent publication journal');
  return pending[0]||null;
}
async function draftFor(bucket,book,owner){
  const {draft,drafts}=book.value;
  if(draft?.actor===owner)return draft;
  if(!Object.hasOwn(drafts,owner))return null;
  const entry=drafts[owner];
  const d=(await prior(bucket,draftKey(entry.ref))).value;
  if(!d||d.actor!==owner||d.version!==entry.version||!!d.pending!==entry.pending)
    throw Error('Inconsistent draft record');
  return d;
}
async function setDraft(bucket,book,owner,d){
  const data=book.value;
  if(d&&d.actor!==owner)throw Error('Draft owner mismatch');
  if(data.draft?.actor===owner)data.draft=null;
  if(!d){delete data.drafts[owner];return}
  // No email in the object path. An abandoned write has no reachable pointer.
  const bytes=JSON.stringify(d),ref=await readingDigest(bytes);
  await bucket.put(draftKey(ref),bytes,condition(''));
  data.drafts[owner]={ref,...draftMetadata(d)};
}
async function audit(bucket,url,viewer=null){
  const cursor=url.searchParams.get('cursor')||'';
  if(cursor&&!/^[a-f0-9]{64}$/.test(cursor))return empty(400);
  const page=cursor?await prior(bucket,auditKey(cursor)):await journal(bucket);
  if(!page.value)return empty(404);
  const {items,cursor:next}=page.value;
  const visible=viewer===null?items:items.filter(item=>item.actor===viewer||item.owner===viewer);
  return jsonResponse({items:visible,cursor:next});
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
async function draftView(env,actor,book,current,d){
  if(d===undefined)d=await draftFor(env.SCANS,book,actor);
  const ready=wrapOK(env)&&!!(await prior(env.SCANS,connectionKey)).value?.ready;
  const shared={ready,version:'',base:current.version,source:current.source,saved:'',pending:false,submitted:''};
  if(!d)return jsonResponse(shared);
  if(d.actor!==actor)return editionConflict();
  const {version,base,source,baseSource,saved,pending}=d;
  return jsonResponse({ready,version,base:d.release===editionKey?base:'previous-release-'+base,source,baseSource,
    saved,pending:!!pending,submitted:d.submitted||''});
}
async function rebuild(bucket,source,current){
  return compileReadings(source,volumes,async path=>(await unpack(bucket,path)).json(),current);
}
async function drafts(env,actor,input,retries=1){
  const bucket=env.SCANS,book=await journal(bucket),d=await draftFor(bucket,book,actor);
  const current=(await live(bucket)).value;
  if(!input)return draftView(env,actor,book,current,d);
  if(input.version!==(d?.version||'')||input.base!==current.version||d?.pending)return editionConflict();
  const {source}=input;
  let checked;
  try{checked=await rebuild(bucket,source,current)}
  catch{return problem(422,'One or more corrections failed validation. Check the passage, marked references and batch limits.')}
  const ids=differences(d?.source||current.source,source);
  const clear=sameReadings(source,current.source);
  const version=crypto.randomUUID();
  const next=clear?null:{actor,source,base:current.version,baseSource:current.source,
    release:editionKey,version,saved:nowISO(),target:checked.version};
  await setDraft(bucket,book,actor,next);
  if(!await record(bucket,book,actor,clear?'Cleared draft':'Saved draft',ids,
    {draft:version,from:d?.target||current.version,to:checked.version})){
    // An unrelated editor may have won the conditional swap. Recheck both
    // this actor's draft and the reader before merging against a newer journal.
    return retries?drafts(env,actor,input,retries-1):editionConflict();
  }
  return draftView(env,actor,book,current,next);
}
async function publish(env,actor,input,owner=actor){
  const bucket=env.SCANS;
  let book=await journal(bucket);
  const lock=publishingOwner(book);
  if(lock&&lock!==owner)return problem(409,'Another publication is unfinished. Refresh after it completes. Your draft is saved.');
  const d=await draftFor(bucket,book,owner);
  if(!d||(owner!==actor&&!d.submitted&&!d.pending)||d.release!==editionKey||d.version!==input.version||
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
  if(actor!==owner)meta.owner=owner;
  // Once locked, an unrelated editor may still save work. If that races
  // with a checkpoint, retry only when the exact lock record is unchanged.
  async function checkpoint(action,nextDraft){
    const ref=book.value.drafts[owner]?.ref;
    const detail={...meta,commit:d.pending.commit,blob:d.pending.blob,
      startedBy:d.pending.startedBy!==actor?d.pending.startedBy:undefined};
    await setDraft(bucket,book,owner,nextDraft);
    if(await record(bucket,book,actor,action,ids,detail))return true;
    const fresh=await journal(bucket);
    if(!ref||publishingOwner(fresh)!==owner||fresh.value.drafts[owner]?.ref!==ref)return false;
    if(nextDraft)fresh.value.drafts[owner]=book.value.drafts[owner];
    else delete fresh.value.drafts[owner];
    book=fresh;
    return record(bucket,book,actor,action,ids,detail);
  }
  try{
    const token=await appToken(connection.app);
    let remote=await appRead(token);
    // Lock the exact already-reviewed draft before any public write. During
    // recovery, accept only the original source or this precise target.
    if(!d.pending){
      if(!sameReadings(remote.source,d.baseSource))return upstreamConflict();
      d.pending={sha:remote.sha,startedBy:actor};
      await setDraft(bucket,book,owner,d);
      if(!await record(bucket,book,actor,'Started publication',ids,meta))return editionConflict();
    }
    if(!d.pending.blob){
      if(!sameReadings(remote.source,d.source)){
        if(d.pending.sha!==remote.sha||!sameReadings(remote.source,d.baseSource))return upstreamConflict();
        const result=await appWrite(token,remote.sha,d.source,d.version);
        d.pending.commit=result.commit;
        d.pending.blob=result.sha;
      }else{
        // A previous request may have lost the successful PUT response.
        d.pending.blob=remote.sha;
      }
      if(!await checkpoint('Committed corrections',d))return editionConflict();
    }
    remote=await appRead(token);
    if(remote.sha!==d.pending.blob||!sameReadings(remote.source,d.source))return upstreamConflict();
    next.github=remote.sha;
    if(!alreadyLive&&!await revise(bucket,editionKey,current.etag,next))return editionConflict();
    if(!await checkpoint('Published',null))return editionConflict();
    return jsonResponse(next);
  }catch(error){
    if(error.status===409)return upstreamConflict();
    return problem(503,'Publication could not be confirmed. Refresh and resume the saved draft. The same change will not be committed twice.');
  }
}
