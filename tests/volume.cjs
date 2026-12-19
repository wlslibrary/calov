// Run after python3 publisher/volume.py. All responses come from the static build.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const three=process.argv.includes('--volume-3');
const two=process.argv.includes('--volume-2'),endLeaf=three?1294:two?726:1346,opening=three?40:two?22:50;
const dir=path.resolve(__dirname,'../build-private',three?'v03':two?'v02':'');
const {work:w,passages,authorities}=require(path.join(dir,'volume-data.json'));
const root=path.join(dir,'site');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const boot=html.match(/<script [^>]*id="records"[^>]*>(.*?)<\/script>/s)[1];
const files=new Map();
for(const name of fs.readdirSync(path.join(root,w.base))){
  if(/^(part-\d+|authorities)\.json$/.test(name))
    files.set(w.base+name,fs.readFileSync(path.join(root,w.base,name),'utf8'));
}
require('../reader/render.js');
require('../reader/search.js');
require('../reader/volume.js');
const byId=new Map(passages.map(b=>[b.id,b]));
const entities=new Set(authorities.map(a=>a.id));

// Count the real coverage independently. English and linked data may grow.
function coverage(){
  assert.equal(w.pages.length,endLeaf);
  assert.equal(byId.size,three?8093:two?4135+w.supplement.blocks:8896);
  assert.equal(entities.size,authorities.length);
  assert.deepEqual(w.pages.flatMap(p=>p.blocks),passages.map(b=>b.id));
  const counts={passages:passages.length,authorities:authorities.length,
    textPages:w.pages.filter(p=>p.blocks.length).length};
  for(const k of ['lines','mentions','links','topics','discourse','phrases'])
    counts[k]=passages.reduce((sum,b)=>sum+(b[k]?.length||0),0);
  assert.equal(counts.textPages,three?1283:two?714:1331);
  assert.equal(counts.lines,three?50021:two?24927+w.supplement.segments:52899);
  assert.equal(new Set(passages.flatMap(b=>b.lines.map(l=>l[1]))).size,counts.lines);
  if(three)assert.ok(counts.mentions>16000&&counts.links>=307&&counts.authorities>2000);
  else if(two)assert.ok(counts.mentions>9500&&counts.links>=95&&counts.authorities>1500);
  else assert.ok(counts.mentions>20000 && counts.links>3000 && counts.authorities>2000);
  assert.deepEqual(counts,w.counts);
  const translated=new Set();
  for(const t of w.translations){
    assert.equal(t.ids.length,1,t.id);
    const id=t.ids[0];
    assert.equal(byId.get(id)?.seq,t.seq,t.id);
    assert.ok(t.text.trim() && !translated.has(id),t.id);
    translated.add(id);
  }
  assert.equal(translated.size,w.english.translated);
  assert.equal(w.english.total,passages.length);
  assert.ok(translated.size>=61);
  console.log(counts.textPages+' transcribed leaves, '+counts.passages+' blocks, '+counts.lines+
    ' lines, '+translated.size+' translated blocks, '+counts.mentions+' mentions, '+counts.links+' references.');
}

// Read the rendered text and link positions independently of the renderer's offsets.
function inspect(html){
  let text='';
  const stack=[],links=[],boundaries=new Set(),breaks=[];
  for(const tag of html.match(/<[^>]+>|[^<]+/g)){
    if(!tag.startsWith('<')){
      boundaries.add(text.length);
      text+=tag.replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&quot;','"')
        .replaceAll('&#39;',"'").replaceAll('&amp;','&');
    }else if(tag==='<br>')breaks.push(text.length);
    else if(tag.startsWith('</')){
      const {name,control}=stack.pop();
      assert.equal(tag,'</'+name+'>');
      if(control)control.end=text.length;
    }else{
      const id=tag.match(/data-(?:ref|entity)="([^"]+)"/)?.[1];
      const control=id && {id,start:text.length};
      if(control)links.push(control);
      stack.push({name:tag.match(/^<(\w+)/)[1],control});
    }
  }
  assert.equal(stack.length,0);
  return {text,links,boundaries,breaks};
}

function rendering(){
  const seen=new Set();
  for(const b of passages){
    if(b.target)assert.equal(byId.get(b.target)?.seq,b.seq,b.id);
    for(const t of b.topics)assert.ok(entities.has(t.concept),t.id);
    const links=[...b.mentions,...(b.links||[])].sort((a,z)=>a.start-z.start);
    let end=0;
    for(const l of links){
      assert.ok(!seen.has(l.id),l.id);
      seen.add(l.id);
      assert.ok(l.start>=end && l.start<l.end && l.end<=b.text.length,b.id+' invalid or overlapping link '+l.id);
      assert.equal(b.text.slice(l.start,l.end),l.form??l.quote,l.id);
      assert.ok(l.entity?entities.has(l.entity):byId.has(l.target),l.id);
      end=l.end;
    }
    const ranges=links.filter(l=>l.end-l.start>2).map(l=>[l.start+1,l.end-1]);
    for(const lined of [false,true]){
      const options=lined?{lined,italic:true,ranges,hitOffset:ranges[0]?.[0]}:{};
      const html=CalovRender.rich(b,options);
      // Distinguish preserved source signs from the signs inserted in Lines.
      const reading=inspect(lined?html.replaceAll('¬<br>','<br>').replace(/¬$/,''):html);
      const start=lined && b.startOfWord?b.startOfWord.length+1:0;
      const limit=lined?(b.lineEnd??b.text.length):b.text.length;
      assert.equal(reading.text,lined?(b.originalText??b.text):b.text,b.id);
      assert.deepEqual(reading.links,links.filter(l=>l.start<limit).map(l=>({
        id:l.entity||l.id,start:start+l.start,end:start+Math.min(l.end,limit)
      })),b.id);
      if(lined){
        assert.deepEqual(reading.breaks,b.lines.slice(1).map(l=>l[0]+start),b.id);
        assert.equal(html.match(/¬<br>/g)?.length||0,b.lines.slice(1).filter(l=>l[3]).length,b.id);
        if(b.lineEnd)assert.ok(html.endsWith('¬'),b.id);
      }else{
        const joins=b.lines.slice(1).filter(l=>l[3]).map(l=>l[0]);
        if(b.lineEnd)joins.push(b.lineEnd);
        for(const i of joins){
          if(links.some(l=>l.start===i||l.end===i))continue;
          if(/\p{L}/u.test(b.text[i-1]) && /\p{L}/u.test(b.text[i]))
            assert.ok(!reading.boundaries.has(i),b.id+' split at '+i);
        }
      }
    }
  }
  console.log('All blocks, source line breaks, word joins and link extents verified.');
}

function navigation(){
  const controls={};
  for(const key of ['pageQuery','pageType','pageRows','pageCount','morePages','currentPage'])
    controls[key]={value:'',focus(){}};
  global.document={getElementById:key=>controls[key]};
  const {pageQuery:q,pageType:scope,pageRows:rows,morePages:more,currentPage}=controls;
  let target,shown=[];
  rows.children=[];
  rows.replaceChildren=()=>{shown=[]};
  rows.insertAdjacentHTML=(_,markup)=>{
    for(const m of markup.matchAll(/data-jump="(\d+)"/g))shown.push(Number(m[1]));
  };
  CalovVolume.chooser(w,()=>{},p=>{target=p},w.pages[opening-1]);
  assert.equal(shown.length,40);
  more.onclick();
  assert.equal(shown.length,80);
  function search(value){
    q.value=value;
    q.oninput();
    return shown;
  }
  for(const term of ['1','page 1','scan '+(opening-1),'leaf '+String(opening).padStart(4,'0')])assert.deepEqual(search(term),[opening]);
  assert.deepEqual(search('leaf '+endLeaf),[endLeaf]);
  rows.onclick({target:{closest:()=>({dataset:{jump:String(shown[0])}})}});
  assert.equal(target,w.pages.at(-1));
  assert.deepEqual(search('leaf '+(endLeaf+1)),[]);
  currentPage.onclick();
  assert.deepEqual(shown,[opening]);
  q.value='';
  scope.value='en';
  scope.onchange();
  while(!more.hidden){
    const before=shown.length;
    more.onclick();
    assert.ok(shown.length>before && shown.length<=w.pages.length);
  }
  assert.deepEqual(shown,[...new Set(w.translations.map(t=>t.seq))].sort((a,b)=>a-b));
}

async function loading(){
  // Stub the real shell and same-origin fetch. A bad packet must never leave
  // a partial page, poison the request cache or silently turn into zero hits.
  global.document={getElementById:id=>id==='records'?{textContent:boot,dataset:{}}:null};
  let data;
  await CalovVolume.start(d=>{data=d});
  assert.equal(data.work.revision,w.revision);
  const v=CalovVolume.create(data),calls=new Map(),faults=new Map();
  global.fetch=async(url,options)=>{
    assert.equal(options.credentials,'same-origin');
    calls.set(url,(calls.get(url)||0)+1);
    const fault=faults.get(url);
    faults.delete(url);
    if(!files.has(url)||fault==='offline')return {ok:false};
    const packet=JSON.parse(files.get(url));
    if(fault==='old')packet.revision='old';
    if(fault==='English')packet.translations.pop();
    if(fault==='short')packet.items.pop();
    return {ok:true,json:async()=>packet};
  };
  const part=p=>w.base+'part-'+Math.floor((p.seq-1)/w.chunkSize)+'.json';
  const first=v.bySeq(w.opening),dest=v.bySeq(two?'128':'198'),other=v.bySeq(three?1276:two?670:1296);
  assert.ok(!v.complete&&!v.indexed&&v.ready(first)&&v.ready(v.bySeq(endLeaf)));
  assert.equal(v.pageOf(w.openingPassage),first);
  assert.equal(v.pageOf(dest.blocks[0]),dest);
  assert.equal(v.pageOf(dest.id),dest);
  assert.equal(v.byId(dest.blocks[0]),undefined);
  assert.ok(data.work.translations.length<w.translations.length);
  assert.ok(data.work.translations.every(t=>t.seq===w.opening));
  assert.ok(!v.translations.has(dest.blocks[0]));
  faults.set(part(dest),'English');
  await assert.rejects(v.ensure(dest),/Incomplete English section/);
  assert.ok(!v.ready(dest)&&!v.translations.has(dest.blocks[0]));
  faults.set(part(dest),'old');
  await assert.rejects(v.ensure(dest),/Edition changed/);
  assert.ok(!v.ready(dest));
  assert.deepEqual(v.onPage(dest),[]);
  await Promise.all([v.ensure(dest),v.ensure(dest)]);
  assert.equal(calls.get(part(dest)),3);
  assert.ok(v.translations.has(dest.blocks[0]));
  assert.deepEqual(v.onPage(dest).map(b=>b.id),dest.blocks);
  faults.set(part(other),'short');
  await assert.rejects(v.ensure(other),/Invalid reading order/);
  assert.ok(!v.ready(other));
  await v.ensure(other);
  const catalog=w.base+'authorities.json';
  faults.set(catalog,'short');
  await assert.rejects(v.index(),/Incomplete index/);
  assert.ok(!v.indexed && !data.authorities.length);
  await Promise.all([v.index(),v.index()]);
  assert.equal(calls.get(catalog),2);
  assert.ok(v.indexed&&!v.complete);
  assert.deepEqual(data.authorities,authorities);
  const missing=part(v.bySeq(7));
  faults.set(missing,'offline');
  await assert.rejects(v.all(),/Unavailable part-0/);
  assert.ok(!v.complete);
  await Promise.all([v.all(),v.all()]);
  assert.ok(v.complete);
  assert.equal(calls.get(missing),2);
  for(const page of data.work.pages){
    assert.ok(v.ready(page),page.id);
    assert.deepEqual(v.onPage(page).map(b=>b.id),page.blocks,page.id);
    for(const id of page.blocks)assert.equal(v.pageOf(id),page,id);
  }
  assert.deepEqual(data.passages,passages);
  assert.deepEqual(data.work.translations,w.translations);
  const local=CalovVolume.create({work:{...w,offline:true},passages,authorities});
  assert.ok(local.complete && local.indexed && local.ready(local.bySeq(endLeaf)));
  assert.equal(local.byId(w.openingPassage),byId.get(w.openingPassage));
  const prior=new Map(calls);
  await Promise.all([v.all(),v.index(),v.ensure(dest),local.all(),local.index()]);
  assert.deepEqual(calls,prior);
  const corpus={passages:data.passages.filter(b=>b.role!=='fw')};
  const find=CalovSearch.createIndex(data.authorities);
  assert.ok(find('salutem aeternam').some(r=>r.record.id==='eternal-salvation'));
  if(three){
    const idx=passages.filter(b=>b.seq>=1276);
    assert.equal(idx.length,237);
    assert.equal(idx.filter(b=>b.indexQuestion).length,73);
    assert.ok(idx.filter(b=>b.indexQuestion).every(b=>b.indexQuestion===b.links[0].target));
    assert.equal(w.pages.filter(p=>p.aiTranscription).length,14);
    assert.ok(w.pages.slice(1289).every(p=>!p.hasEnglish&&!p.blocks.length));
    assert.ok(byId.get('cal-v3-x0978-04').verification==='pending');
    assert.ok(CalovSearch.query(corpus,{form:'Trinitate'}).hits>10);
    for(const form of ['Glauben','Glau¬ben']){
      const german=CalovSearch.query(corpus,{form}).results.find(x=>x.id==='cal-v3-x1118-03');
      assert.ok(german?.ranges.some(([a,z])=>byId.get(german.id).text.slice(a,z)==='Glau¬ben'));
    }
    assert.ok(w.readingTerms.every(t=>byId.get(t.id).seq===t.seq));
  }else if(two){
    assert.ok(find('middle knowledge').some(r=>r.record.id==='middle-knowledge'));
    assert.ok(CalovSearch.query(corpus,{form:'scientia media'}).hits>0);
    assert.equal(w.pages.filter(p=>!p.blocks.length).length,12);
    assert.ok(w.pages.slice(677,720).every(p=>p.blocks.length&&p.hasEnglish&&p.aiTranscription));
    assert.ok(w.pages.slice(720).every(p=>!p.blocks.length && !p.hasEnglish && p.description));
    assert.equal(passages.filter(b=>b.seq<=677).length,4135);
    assert.ok(passages.some(b=>b.seq===720&&b.correction?.page===559&&b.links.length));
    assert.ok(passages.some(b=>b.seq===684&&b.mentions.some(m=>m.book==='Gen'&&m.chapter===1)));
    const supplement=passages.filter(b=>b.seq>=678);
    assert.equal(supplement.filter(b=>b.correction).length,108);
    assert.ok(supplement.every(b=>b.verification==='pending'&&(b.links||[]).every(l=>byId.get(l.target)?.part==='body')));
    assert.ok(supplement.some(b=>b.unresolvedPages?.some(x=>x.form==='p5.76')&&!b.links.some(l=>l.page===5||l.page===76)));
    assert.ok(byId.get('cal-v2-x0685-15').mentions.some(m=>m.book==='Ps'&&m.chapter===53));
    assert.ok(byId.get('cal-v2-x0684-14').links.some(l=>l.page===607));
    assert.ok(passages.some(b=>b.seq===688&&b.indexTerm));
    assert.ok(passages.some(b=>b.seq===706&&b.indexTerm));
  }else{
  assert.ok(find('Matt 16:17').some(r=>r.record.label==='Matthew 16:16–17'));
  assert.equal(CalovSearch.query(corpus,{form:'cognitionis'}).hits,19);
  assert.equal(CalovSearch.query(corpus,{form:'salutem aeternam'}).hits,35);
  }
  assert.equal(CalovSearch.query(corpus,{entity:'eternal-salvation',review:'all'}).hits,
    passages.reduce((n,b)=>n+b.mentions.filter(m=>m.entity==='eternal-salvation').length,0));
  console.log('Verified page navigation, revision isolation, retries, deduplication and whole-volume search.');
}

async function main(){
  coverage();
  rendering();
  navigation();
  await loading();
}
main().catch(error=>{console.error(error);process.exitCode=1});
