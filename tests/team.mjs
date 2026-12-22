// Runs against both release bundles in edition.mjs. The Access signatures,
// private bucket, and GitHub installation are all local fixture data.
import {strict as assert} from 'node:assert';

export async function testTeam({request,sign,token,email,other,decision,payload,before}){
  const member='editor@example.org',editor=await sign(member);
  const peer='colleague@example.org',publisher=await sign(peer);
  const team='/editor/team',draft='/editor/draft',cases='/editor/decisions';
  const submit='/editor/submit',review='/editor/review',publish='/editor/publish';
  const audit='/editor/audit',reader='/edition.json';
  const pair=({version,base})=>({version,base});
  const approval=(action,item)=>({action,email:member,...pair(item)});
  async function check(status,path,user=token,data,site){
    const response=await request(path,data,user,undefined,site);
    assert.equal(response.status,status,(data?'POST ':'GET ')+path+' '+(data?.action||''));
    return response;
  }
  const json=async (...args)=>(await check(200,...args)).json();

  // A Calov editor must be individually authorized even with a signed token.
  for(const user of ['',other,editor]){
    await check(403,team,user);
    for(const p of [team,submit,review])await check(403,p,user,{});
  }
  const start=await json(team);
  const grant={action:'grant',email:member,role:'editor',version:start.version};
  await check(403,team,token,grant,'https://other.example.org');
  await check(400,team,token,{...grant,role:'admin'});
  await check(400,team,token,{...grant,email});
  await check(400,team,token,{...grant,email:'*@example.org'});
  const added=await json(team,token,grant);
  assert.ok(added.members.some(m=>m.email===member&&m.role==='editor'));
  assert.notEqual(added.version,start.version);
  await check(409,team,token,{...grant,email:peer});
  await check(403,draft,publisher);
  const roster=await json(team,token,{...grant,email:peer,role:'publisher',version:added.version});
  assert.ok(roster.members.some(m=>m.email===peer&&m.role==='publisher'));
  for(const claims of [{aud:['1'.repeat(64)]},{exp:1},{iss:'https://another.cloudflareaccess.com'}]){
    await check(403,draft,await sign(member,claims));
  }
  const wrongSignature=editor.split('.');
  wrongSignature[2]=other.split('.')[2];
  await check(403,draft,wrongSignature.join('.'));
  for(const user of [editor,publisher]){
    await check(200,'/editor/',user);
    await check(403,team,user);
    await check(403,team,user,{...grant,version:roster.version,role:'publisher'});
    await check(403,'/editor/setup',user);
    await check(403,'/editor/setup/return',user);
  }
  const initial=await json(draft,editor);
  assert.equal(initial.email,member);
  assert.equal(initial.role,'editor');
  assert.equal((await json(draft,await sign(member.toUpperCase()))).email,member);
  assert.equal((await json(draft,publisher)).role,'publisher');
  assert.equal(initial.version,'');

  // Shared case decisions preserve the identity and note of the earlier reviewer.
  const prior=await json(cases,editor);
  assert.equal(prior.email,member);
  assert.equal(prior.role,'editor');
  const next={...decision,note:'Follow-up from another editor',version:prior.version};
  const updated=await json(cases,editor,next);
  const item=updated.items[decision.id];
  assert.equal(item.actor,member);
  assert.ok(item.prior);
  const path=cases+'?'+new URLSearchParams({case:decision.id,before:item.prior});
  const earlier=(await json(path,publisher)).item;
  assert.equal(earlier.actor,email);
  assert.equal(earlier.note,decision.note);
  await check(409,cases,token,next);

  // Saving alone does not expose the draft for review. A new save invalidates
  // an earlier approval link even when the proposed text happens to be identical.
  const saved=await json(draft,editor,payload);
  assert.ok(!saved.submitted);
  assert.deepEqual((await json(team)).submissions,[]);
  await check(403,publish,editor,pair(saved));
  await check(409,review,token,approval('inspect',saved));
  await check(409,review,token,approval('publish',saved));
  await check(403,submit,publisher,pair(saved));
  await check(403,submit,editor,pair(saved),'https://other.example.org');
  const first=await json(submit,editor,pair(saved));
  assert.ok(Number.isFinite(Date.parse(first.submitted)));
  const resaved=await json(draft,editor,{...payload,version:first.version});
  assert.notEqual(resaved.version,first.version);
  assert.ok(!resaved.submitted);
  assert.deepEqual((await json(team)).submissions,[]);
  await check(409,review,token,approval('publish',first));
  await check(409,submit,editor,pair(first));
  const second=await json(submit,editor,pair(resaved));
  await check(200,review,token,approval('return',second));
  assert.deepEqual((await json(team)).submissions,[]);
  const returned=await json(draft,editor);
  assert.ok(!returned.submitted);
  assert.deepEqual(returned.source,payload.source);
  await check(409,review,token,approval('publish',second));

  // Only the administrator can inspect and approve the exact submitted draft.
  const current=await json(submit,editor,pair(returned));
  const list=(await json(team)).submissions;
  assert.equal(list.length,1);
  assert.equal(list[0].email,member);
  assert.deepEqual(pair(list[0]),pair(current));
  assert.equal(list[0].submitted,current.submitted);
  const inspect=approval('inspect',current),approve=approval('publish',current);
  for(const user of [publisher,editor]){
    await check(403,review,user,inspect);
    await check(403,review,user,approve);
  }
  await check(403,review,token,approve,'https://other.example.org');
  await check(409,review,token,{...approve,base:'0'.repeat(64)});
  await check(409,review,token,approval('publish',first));
  assert.deepEqual((await json(reader,'')).source,before.source);
  const preview=await json(review,token,inspect);
  assert.equal(preview.stale,false);
  assert.equal(preview.active,true);
  assert.equal(preview.changes.length,1);
  const [change]=preview.changes;
  const proposed=payload.source.changes.find(c=>c.passage===change.passage);
  const old=before.source.changes.find(c=>c.passage===change.passage);
  assert.deepEqual(change.latin,[old?.latin??proposed.baseLatin,proposed.latin]);
  assert.deepEqual(change.english,[old?.english??proposed.baseEnglish,proposed.english]);
  // An already open approval window cannot publish a removed editor's work.
  const revoked=await json(team,token,{action:'remove',email:member,version:(await json(team)).version});
  await check(403,draft,editor);
  await check(409,review,token,approve);
  assert.equal((await json(review,token,inspect)).active,false);
  await json(team,token,{...grant,version:revoked.version});
  assert.equal((await json(review,token,inspect)).active,true);
  const result=await json(review,token,approve);
  assert.deepEqual(result.source,payload.source);
  assert.deepEqual(await json(reader,''),result);
  for(const privateValue of [email,member,peer,decision.note,next.note]){
    assert.ok(!JSON.stringify(result).includes(privateValue));
  }
  assert.equal((await json(draft,editor)).version,'');
  assert.deepEqual((await json(team)).submissions,[]);
  await check(409,review,token,approve);
  const history=await json(audit,editor);
  const published=history.items.find(entry=>entry.action==='Published');
  assert.equal(published.actor,email);
  assert.equal(published.owner,member);
  assert.ok(history.items.every(entry=>entry.actor===member||entry.owner===member));
  assert.ok(!(await json(audit,publisher)).items.some(entry=>entry.owner===member));
  if(history.cursor){
    const older=await json(audit+'?cursor='+history.cursor,editor);
    assert.ok(older.items.every(entry=>entry.actor===member||entry.owner===member));
  }

  // The same unexpired session must stop working on the next private request.
  const removed=await json(team,token,{action:'remove',email:member,version:(await json(team)).version});
  assert.ok(!removed.members.some(m=>m.email===member));
  for(const p of ['/editor/',draft,audit,cases,path])await check(403,p,editor);
  await check(403,draft,editor,payload);
  await check(403,submit,editor,pair(current));
  await check(200,draft,publisher);
  await json(team,token,{...grant,email:peer,version:removed.version});
  assert.equal((await json(draft,publisher)).role,'editor');
  await check(403,publish,publisher,pair(current));
  await check(200,reader,editor);
  console.log('Edition membership, decision history, review, publication attribution and immediate removal passed.');
}
