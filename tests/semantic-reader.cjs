// node tests/semantic-reader.cjs [path/to/volume-data.json]
'use strict';
const assert=require('node:assert/strict');
require('../reader/search.js');
require('../reader/render.js');
const {query,roleEvidence}=CalovSearch;
const text='📖 Objicitur fides salvifica. R. Fides. Respondetur etiam.';
function span(form){
  const start=text.indexOf(form);
  assert.ok(start>=0);
  return {start,end:start+form.length};
}
const cue=(id,role,evidence,review='candidate')=>({
  id,role,evidence,review,...span(evidence)
});
const objection=cue('o','objection','Objicitur');
const answer=cue('a','reply','R.','accepted');
const second=cue('b','reply','Respondetur');
const mention=(id,concept,form)=>({id,concept,entity:concept,form,review:'candidate',...span(form)});
const faith=mention('m1','faith','fides');
const savingFaith=mention('m2','saving-faith','fides salvifica');
const b={
  id:'p',volume:1,part:'body',scope:'h',text,lines:[[0]],styles:[],
  discourse:[objection,second,answer,{...answer,end:answer.end+1},
    {...answer,evidence:'stale'},{...objection,review:'rejected'}],
  mentions:[faith],phrases:[savingFaith,{...savingFaith,id:'bad',form:'stale'}],
  topics:[{concept:'saving-faith',role:'main-treatment',review:'candidate'}]
};
const other={id:'p2',volume:2,part:'body',text:'Fides et lex.'};
const margin={...b,id:'m',part:'margin',volume:2};
const corpus={passages:[b,margin,other]};
const all={discourse:'reply',review:'all',volumes:[1]};
assert.deepEqual(roleEvidence(b,'accepted'),[answer]);
assert.deepEqual(roleEvidence(b,'all'),[objection,answer,second]);
assert.deepEqual(roleEvidence(b,'all','reply'),[answer,second]);
assert.equal(query(corpus,{discourse:'objection'}).hits,0);
assert.equal(query(corpus,{...all,discourse:'objection'}).hits,1);
assert.equal(query(corpus,{...all,part:'margin'}).hits,0);
assert.deepEqual(query(corpus,{...all,volumes:[2]}).passages,['m']);
const role=query(corpus,{...all,form:' '});
assert.equal(role.hits,1);
assert.deepEqual(role.results[0],{
  id:'p',volume:1,scope:'h',count:1,discourse:[answer,second],
  ranges:[answer,second].map(m=>[m.start,m.end])
});
const phrase=query(corpus,{...all,concept:'saving-faith',mode:'mentions'});
assert.equal(phrase.hits,1);
assert.deepEqual(phrase.results[0].ranges,[[savingFaith.start,savingFaith.end]]);
assert.equal(query(corpus,{...all,entity:'saving-faith'}).hits,1);
assert.equal(query(corpus,{...all,entity:'saving-faith',review:'accepted'}).hits,0);
assert.equal(query(corpus,{...all,concept:'saving-faith',mode:'discussion',role:'main-treatment'}).hits,1);
assert.equal(query(corpus,{...all,concept:'saving-faith',mode:'discussion',role:'reference'}).hits,0);
assert.equal(query(corpus,{...all,form:'fides'}).hits,2);
assert.equal(query(corpus,{form:'fides'}).hits,5);
const html=CalovRender.rich(b,{ranges:phrase.results[0].ranges});
assert.equal(html.match(/role="button"/g)?.length,1);
assert.ok(html.includes('data-entity="faith"'));
assert.equal(html.replace(/<[^>]+>/g,''),text);

// Evidence belongs to the Latin, including the offsets after non-BMP text.
const english={id:'p',volume:1,part:'body',text:'Saving faith.',latin:b};
const en={passages:[english,{...english,id:'misaligned'},{...english,latin:undefined}]};
const enQuery={...all,language:'en'};
const translated=query(en,enQuery);
assert.equal(translated.hits,1);
assert.deepEqual(translated.results[0].ranges,[]);
assert.deepEqual(translated.results[0].discourse,[answer,second]);
assert.deepEqual(query(en,{...enQuery,form:'faith'}).results[0].ranges,[[7,12]]);
assert.equal(query(en,{...enQuery,form:'Objicitur'}).hits,0);
console.log('Checked exact Latin cues, passage counts, phrase links, review status, scopes and English alignment.');

if(process.argv[2]){
  const {work,authorities,passages}=JSON.parse(require('node:fs').readFileSync(process.argv[2],'utf8'));
  const ids=new Set(passages.map(p=>p.id));
  const byAuthority=new Map(authorities.map(a=>[a.id,a]));
  const roles=new Map();
  let n=0,phrases=0;
  for(const p of passages){
    if(p.scope)assert.ok(ids.has(p.scope),p.id+' unknown heading');
    const valid=roleEvidence(p,'all');
    assert.equal(valid.length,p.discourse?.length||0,p.id+' stale role');
    n+=valid.length;
    for(const m of valid){
      if(!roles.has(m.role))roles.set(m.role,new Set());
      roles.get(m.role).add(p.id);
    }
    for(const m of p.phrases||[]){
      assert.ok(byAuthority.has(m.concept),p.id+' unknown phrase');
      assert.equal(p.text.slice(m.start,m.end),m.form);
      assert.ok(query({passages:[p]},{concept:m.concept,mode:'mentions',review:'all'}).hits);
      phrases++;
    }
  }
  assert.ok(n>0);
  assert.equal(n,work.counts.discourse);
  for(const [role,expected] of roles){
    const hits=query({passages},{discourse:role,review:'all'});
    assert.equal(hits.hits,expected.size);
    assert.deepEqual(hits.passages,[...expected]);
  }
  for(const a of authorities)for(const id of a.related||[]){
    assert.ok(id!==a.id&&byAuthority.get(id)?.kind==='Concept',a.id+' invalid relation '+id);
  }
  console.log('Verified '+n+' cues for '+roles.size+' roles, '+phrases+' phrase mentions and all related concept IDs.');
}
