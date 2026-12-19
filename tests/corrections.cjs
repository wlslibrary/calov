/* Node 22+, no dependencies. Run with --synthetic to omit Review 3 fixtures.
   node tests/corrections.cjs [build-private/review-3] */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
require('../reader/corrections.js');
const {apply} = globalThis.CalovCorrections;

function change(b,t,edit) {
  return {volume:b.volume,leaf:b.seq,passage:b.id,baseLatin:b.text,baseEnglish:t.text,
    latin:b.text,english:t.text,...edit};
}
function range(s,q) {
  const start = s.indexOf(q);
  assert.notEqual(start,-1,q);
  return {start,end:start+q.length};
}
function read(s,r) { return s.slice(r.start,r.end); }

const latin = 'Hoc sic Deus ait. Lege p. 41. Vide p. 41.';
const english = 'Thus God speaks. See p. 41.\nCompare p. 41.';
const id = 'cal-v1-x0071-05';
const first = range(latin,'p. 41'), second = latin.lastIndexOf('p. 41');
const e1 = range(english,'41'), e2 = english.lastIndexOf('41');
const b = {
  text:latin, id, volume:1, seq:71, role:'index-entry',part:'index',
  lines:[[0,'a',[1,2,3,4],false],[latin.indexOf(' Lege'),'b',[5,6,7,8],false]],
  styles:[[0,7,'italic'],[latin.indexOf('Lege'),latin.indexOf('Lege')+4,'lang:la']],
  mentions:[{...range(latin,'Deus'),id:'m',form:'Deus',prefix:'Hoc sic ',suffix:latin.slice(12,36)}],
  discourse:[{...range(latin,'ait.'),id:'d',evidence:'ait.'}],
  phrases:[{...range(latin,'Deus ait'),form:'Deus ait'}],
  links:[{...first,quote:'p. 41',id:'a',target:'one',enStart:e1.start,enEnd:e1.end},
    {start:second,end:second+5,quote:'p. 41',id:'b',target:'two'}],
  englishLinks:[{...e1,id:'a'},{start:e2,end:e2+2,id:'b'}]
};
const t = {id:'en-'+id,ids:[id],seq:71,text:english,source:'source-hash',note:'unchanged'};
const initial = structuredClone([b,t]);
const edits = change(b,t,{
  latin:latin.replace('Hoc','Hocce').replace('Lege','Perlege').replace('Vide','Confer'),
  english:english.replace('Thus','𝛂 Thus indeed').replace('Compare','See also')
});
const {block,translation} = apply(b,t,edits);
assert.deepEqual([b,t],initial);
assert.notStrictEqual(block.lines[1][2],b.lines[1][2]);
assert.notStrictEqual(translation.ids,t.ids);
assert.deepEqual(translation,{...t,text:edits.english});
assert.equal(block.text,edits.latin);
assert.equal(block.lines[1][0],edits.latin.indexOf(' Perlege'));
assert.deepEqual(block.styles.map(([a,z]) => block.text.slice(a,z)),['Hocce sic','Perlege']);
assert.equal(read(block.text,block.mentions[0]),'Deus');
assert.equal(block.mentions[0].prefix,'Hocce sic ');
assert.equal(block.mentions[0].suffix,block.text.slice(block.mentions[0].end,block.mentions[0].end+24));
assert.equal(read(block.text,block.phrases[0]),'Deus ait');
assert.equal(read(block.text,block.discourse[0]),'ait.');
assert.deepEqual(block.links.map(l=>l.target),['one','two']);
assert.equal(block.links[0].start,edits.latin.indexOf('p. 41'));
assert.equal(block.links[1].start,edits.latin.lastIndexOf('p. 41'));
assert.equal(block.englishLinks[0].start,edits.english.indexOf('41'));
assert.equal(block.englishLinks[1].start,edits.english.lastIndexOf('41'));
assert.equal(block.links[0].enStart,block.englishLinks[0].start);
assert.equal(block.links[0].enEnd,block.englishLinks[0].end);

function refuses(edit,pattern,b0=b,t0=t) {
  assert.throws(()=>apply(b0,t0,change(b,t,edit)),pattern);
}
for (const edit of [{volume:2},{leaf:72},{passage:id+'x'}]) refuses(edit,/match/);
for (const mismatch of [{seq:9},{id:'other'},{ids:[]},{ids:[id,id]},{ids:['other']}]) {
  refuses({},/match/,b,{...t,...mismatch});
}
refuses({extra:'unexpected'},/complete correction/);
refuses({baseEnglish:'old'},/Reload/);
refuses({baseLatin:'old'},/Reload/);
refuses({},/Change at least/);
for (const invalid of ['',null,{},'  ','x'.repeat(32001)]) refuses({english:invalid},/nonempty/);
for (const invalid of ['<em>word<\/em>','\x00','\u202e','\ud800','\u200b']) {
  refuses({english:english+invalid},/plain English/);
}
refuses({english:english+'x'.repeat(241)},/shorter/);
refuses({latin:latin.replace('Deus','Deum')},/marked term/);
refuses({latin:latin.replace('Deus','Deuss')},/marked term/);
refuses({latin:latin.replace('ait','inquit')},/marked phrase|argument cue/);
refuses({latin:latin.replace('Lege','Percurre')},/topic evidence/,{...b,topics:[{evidence:'Lege'}]});
refuses({latin:latin.replace('41','42')},/references/);
refuses({english:english.replace('p. 41','ch. 41')},/references/);
refuses({english:english+' p. 41.'},/numbers/);
refuses({english:english.replace('\n',' ')},/line breaks/);
refuses({latin:latin.replace('Hoc sic','Nunc')},/boundary/,{...b,styles:[[0,3,'italic']]});
refuses({latin:latin.replace('Hoc sic','Nunc ergo')},/boundary/,{...b,styles:[[0,3,'italic']]});
refuses({latin:latin.replace('Hoc sic','Nunc ergo')},/boundary/,{...b,lines:[[0],[3]]});
refuses({latin:latin.replace('Lege','Liceat')},/divided word/,{...b,lines:[[0],[latin.indexOf('ge'),'',[],true]],styles:[]});
assert.deepEqual([b,t],initial);

// The continuation and provenance remain historical data even when the
// first printed line is corrected and its final word moves in UTF-16.
const joined = {...b,text:'Hoc dicitur',originalText:'Hoc dici',lineEnd:8,continuation:[72,'tur',[1,2,3,4]],
  lines:[[0]],styles:[],mentions:[],phrases:[],links:[],englishLinks:[],discourse:[]};
const moved = apply(joined,t,change(joined,t,{latin:'Illud dicitur'})).block;
assert.equal(moved.lineEnd,10);
assert.deepEqual(moved.continuation,joined.continuation);
assert.equal(moved.originalText,joined.originalText);
for (const latin of ['Hoc dicuntur','Hoc dicitur ipsum']) {
  assert.throws(()=>apply(joined,t,change(joined,t,{latin})),/continued/);
}
console.log('Passed bilingual copy edits, immutable sources, offset checks and rejection cases.');

if (!process.argv.includes('--synthetic')) {
  const root = path.resolve(process.argv[2] || path.join(__dirname,'../build-private/review-3'));
  for (const n of [1,2,3]) {
    const data = JSON.parse(fs.readFileSync(path.join(root,'v0'+n,'volume-data.json')));
    const prefix = 'Æ𝛂 ';
    let refs = 0;
    for (const [i,old] of data.passages.entries()) {
      const source = data.work.translations[i];
      const {block:p,translation:q} = apply(old,source,change(old,source,{
        latin:prefix+old.text,english:prefix+source.text
      }));
      assert.equal(p.originalText,old.originalText);
      assert.equal(q.source,source.source);
      if (old.lineEnd) assert.equal(p.lineEnd,old.lineEnd+prefix.length);
      p.lines.forEach(([a],j)=>assert.equal(a,j ? old.lines[j][0]+prefix.length : 0));
      p.styles.forEach(([a,z],j)=>{
        assert.equal(a,old.styles[j][0]+prefix.length);
        assert.equal(z,old.styles[j][1]+prefix.length);
      });
      for (const key of ['mentions','phrases','discourse','supersededPatterns','links','englishLinks']) {
        for (const [j,mark] of (p[key] || []).entries()) {
          const prev = old[key][j];
          assert.equal(mark.id,prev.id);
          assert.equal(mark.start,prev.start+prefix.length);
          assert.equal(mark.end,prev.end+prefix.length);
          if (key === 'englishLinks') refs++;
          if ('enStart' in mark) {
            assert.equal(mark.enStart,prev.enStart+prefix.length);
            assert.equal(mark.enEnd,prev.enEnd+prefix.length);
          }
        }
      }
      for (const r of p.unresolvedPages || []) assert.equal(p.text.slice(r.start,r.start+r.form.length),r.form);
      for (const [a,num] of p.otherPages || []) assert.ok(p.text.startsWith(String(num),a));
    }
    assert.ok(refs > 0);
    console.log('Volume %d passed for %d passage pairs and %d English locators.',n,data.passages.length,refs);
  }
}
