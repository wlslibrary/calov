// Run with node tests/search.cjs [--benchmark]. No third-party dependencies.
"use strict";
const assert = require("node:assert/strict");
const original = require("../docs/edition/examples/search-cases.json");
require("../reader/search.js");
const {query, createIndex} = globalThis.CalovSearch;
const exercise = corpus => {
  for (const check of original.checks) {
    const response = query(corpus, check.query);
    assert.equal(response.hits, check.hits, JSON.stringify(check.query));
    assert.deepEqual(response.passages, check.passages);
    assert.equal(response.results.reduce((sum, r) => sum+r.count, 0), check.hits);
  }
};
exercise(original);
assert.equal(query(original, {lemma:"fides",review:"all"}).hits, 4);
assert.equal(query(original, {concept:"c-act", review:"all", mode:"mentions"}).hits, 3);
assert.equal(query(original, {concept:"c-act", review:"all", mode:"either"}).hits, 3);
assert.equal(query(original, {scripture:"test:Rom.8.1-3",match:"exact"}).hits, 1);
assert.equal(query(original, {scripture:"other:Rom.8.2"}).hits, 0);
assert.equal(query(original, {form:"fide",partial:true}).hits, 4);
assert.equal(query(original, {form:"fide",caseSensitive:true}).hits, 1);

const text = "📖 Theologiæ   ſacrâ. Θεόλογος ﬃ. הָאָרֶץ [a+b]? Aben Ezr · Aben Ezra";
const passages = [{id:"p1",volume:4,part:"index",text}];
function slices(form, options = {}) {
  const response = query({passages}, {form, ...options});
  return response.results.flatMap(row => row.ranges.map(([a,b]) => text.slice(a,b)));
}
assert.deepEqual(slices("theologiae sacra"), []);
assert.deepEqual(slices("theologiae sacra", {fold:true}), ["Theologiæ   ſacrâ"]);
assert.deepEqual(slices("sacra", {fold:true}), ["ſacrâ"]);
assert.deepEqual(slices("ΘΕΌΛΟΓΟΣ"), ["Θεόλογος"]);
assert.deepEqual(slices("θεολογος", {fold:true}), ["Θεόλογος"]);
assert.deepEqual(slices("הארץ", {fold:true}), ["הָאָרֶץ"]);
assert.deepEqual(slices("ffi", {fold:true}), ["ﬃ"]);
assert.deepEqual(slices("f", {fold:true,partial:true}), ["ﬃ"]);
assert.deepEqual(slices("[a+b]?"), ["[a+b]?"]);
assert.deepEqual(slices("Aben Ezr"), ["Aben Ezr"]);
assert.deepEqual(slices("Aben Ezr", {partial:true}), ["Aben Ezr","Aben Ezr"]);
assert.deepEqual(slices("  "), []);
assert.deepEqual(slices("Aben Ezra",{volumes:[]}), []);

const theology = {kind:"Concept", label:"Theology", aliases:["Sacred doctrine"],
  terms:[["p1","Theologiæ   ſacrâ"],["p2","Theologiæ   ſacrâ"],["p3","Θεόλογος"]]};
const luther = {kind:"Person", label:"Martin Luther", info:"Professor of theology"};
const matthew = {kind:"Scripture", label:"Matthew 16:16–17",
  bible:{scheme:"test",book:"Matt",chapter:16,first:16,last:17}};
const records = [theology, matthew, luther];
const index = createIndex(records);
assert.deepEqual(index().map(r => r.record), [luther, matthew, theology]);
assert.equal(records[0],theology);
assert.deepEqual(index("  THEOLOGY  "), [{record:theology, matchedForm:""}]);
assert.deepEqual(index("theologiae,  sacra","Concept"), [{record:theology, matchedForm:"Theologiæ   ſacrâ"}]);
assert.deepEqual(index("θεολογοσ"), [{record:theology, matchedForm:"Θεόλογος"}]);
assert.deepEqual(index("sacred-doc"), [{record:theology, matchedForm:"Sacred doctrine"}]);
assert.deepEqual(index("sacred","Person"), []);
assert.deepEqual(index("","Person"), [{record:luther, matchedForm:""}]);
assert.deepEqual(index("Matt 16"), [{record:matthew, matchedForm:""}]);
assert.deepEqual(index("Matt. 16:17"), [{record:matthew, matchedForm:""}]);
assert.deepEqual(index("Matthew 16.17–18"), [{record:matthew, matchedForm:""}]);
assert.deepEqual(index("Matthew 16:1"), []);
assert.deepEqual(index("Matt 16:18"), []);

const person = {id:"m7",entity:"ibn-ezra",review:"accepted",form:"Aben Ezr"};
const name = text.lastIndexOf("Aben Ezra");
passages[0].mentions = [
  person, {...person},
  {...person,id:"m8",form:"Aben Ezra",start:name,end:name+9},
  {...person,id:"m9",review:"rejected"}, {...person,id:"m10",review:"candidate"},
  {id:"m11",scheme:"test",book:"John",chapter:1,first:50,endChapter:2,last:3,review:"accepted"}
];
assert.deepEqual(query({passages}, {entity:person.entity}).results, [
  {id:"p1",volume:4,count:2,ranges:[[text.indexOf("Aben"),text.indexOf("Aben")+8],[name,name+9]]}
]);
assert.equal(query({passages},{entity:person.entity,review:"all"}).hits, 3);
assert.equal(query({passages},{scripture:"test:John.2.2"}).hits, 1);
assert.equal(query({passages},{scripture:"test:John.2.4"}).hits, 0);
assert.equal(query({passages},{scripture:"test:John.1.50-2.3",match:"exact"}).hits, 1);

const extra = {...original,release:"test-2",
  defaults:{...original.defaults,volumes:[1,2,3,4]},
  passages:[...original.passages,{id:"test-v4-p1",volume:4,part:"body",text:"Fides."}]};
assert.equal(query(extra,{form:"fides"}).hits, 2);
exercise(original);
console.log(original.checks.length + " handbook cases passed, plus Unicode, entity, scope, citation and snapshot checks.");

if (process.argv.includes("--benchmark")) {
  const corpus = {passages:[]};
  for (let volume = 1; volume <= 12; volume++) {
    for (let n = 0; n < 1000; n++) {
      const id = volume+"-"+n;
      corpus.passages.push({id,volume,part:"body",
        text:"Theologia est habitus practicus. ".repeat(8)+"Fides. "+id,
        mentions:[{id,form:"Fides",lemma:"fides",review:"accepted"}]});
    }
  }
  console.log("Synthetic in-memory sample: 12 × 1,000 passages, " +
              corpus.passages.reduce((n,p) => n+p.text.length,0) + " UTF-16 units.");
  for (const q of [{form:"fides"},{lemma:"fides"},{form:"theologia",fold:true}]) {
    const trial = () => {
      const start = performance.now(), {hits} = query(corpus,q);
      assert.equal(hits, 12000 * (q.fold ? 8 : 1));
      return performance.now()-start;
    };
    trial();
    const median = Array.from({length:5}, trial).sort((a,b)=>a-b)[2];
    console.log(JSON.stringify(q), median.toFixed(1)+" ms (median of 5 after warm-up)");
  }
}
// Also test the generated pilot when built locally.
if (require("node:fs").existsSync(require("node:path").resolve(__dirname, "../dist/passages.json"))) {
  const pilot = require("../dist/passages.json");
  const corpus = {passages:pilot.passages.filter(p=>p.part!=="furniture")};
  const filter = createIndex(pilot.authorities);
  assert.equal(filter().length,pilot.authorities.length);
  assert.deepEqual(filter("salutem aeternam").map(r=>r.record.label),["Eternal salvation"]);
  assert.deepEqual(filter("γνωσις").map(r=>r.record.label),["Knowledge of salvation"]);
  assert.deepEqual(filter("konigs","Place").map(r=>r.record.label),["Königsberg"]);
  assert.deepEqual(filter("Matt 16:17","Scripture").map(r=>r.record.label),["Matthew 16:16–17"]);
  assert.deepEqual(filter("2 Tim 1:13").map(r=>r.record.label),["2 Timothy 1:13"]);
  assert.equal(query(corpus,{form:"De Messia exponitur",part:"body"}).hits,1);
  assert.equal(query(corpus,{form:"nitur"}).hits,0);
  assert.equal(query(corpus,{form:"θεόλογος"}).hits,1);
  assert.equal(query(corpus,{entity:"ibn-ezra"}).hits,0);
  assert.equal(query(corpus,{entity:"ibn-ezra",review:"all"}).hits,3);
  assert.equal(query(corpus,{entity:"ibn-ezra",review:"all",part:"body"}).hits,2);
  assert.equal(query(corpus,{scripture:"pilot:Matt.16.17",review:"all"}).hits,1);
  assert.equal(query(corpus,{scripture:"pilot:Matt.16.18",review:"all"}).hits,0);
  assert.equal(query(corpus,{concept:"theology",mode:"discussion",review:"all"}).hits,3);
  assert.equal(query(corpus,{concept:"theology",mode:"discussion",role:"main-treatment",review:"all"}).hits,2);
  assert.equal(query(corpus,{concept:"theology",mode:"discussion",role:"reference",review:"all"}).hits,1);
  assert.equal(query(corpus,{concept:"theology",mode:"mentions",review:"all"}).hits,4);
  for(const a of pilot.authorities) {
    const q=query(corpus,{entity:a.id,review:"all"});
    assert.equal(q.hits,a.terms.length,a.label);
  }
  const byId = new Map(pilot.passages.map(b=>[b.id,b]));
  const en = {passages:pilot.work.translations.map(t=>({
    id:t.ids[0],part:byId.get(t.ids[0]).part,volume:1,text:t.text
  })).filter(b=>b.part!=='furniture')};
  assert.deepEqual(query(en,{form:'practical habit'}).passages,['cal-v1-p000001']);
  assert.equal(query(en,{form:'predestination'}).hits,4);
  assert.equal(query(en,{form:'predestination',part:'margin'}).hits,1);
  assert.equal(query(en,{form:'knowledge of salvation'}).hits,1);
  assert.equal(query(en,{form:'theologian',part:'body'}).hits,1);
  assert.equal(query(corpus,{form:'practical habit'}).hits,0);
  console.log("Pilot joins, Latin and English search, names, coverage, topics and reference ranges verified.");
}
