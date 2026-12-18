// Run after python3 tests/check_build.py. Uses the same renderer as both readers.
"use strict";
const assert = require("node:assert/strict");
const {passages} = require("../dist/passages.json");
require("../reader/render.js");
const {rich} = globalThis.CalovRender;

const hasRun = (b,phrase) => rich(b).split(/<[^>]+>/g).some(text => text.includes(phrase));
const definition = passages.find(b => b.id === "cal-v1-p000001");
assert.ok(hasRun(definition,"cognitionis"), "Browser Find needs an uninterrupted text run");
const salvation = passages.filter(b => b.text.includes("salutem aeternam"));
assert.equal(salvation.length, 2);
for (const b of salvation) {
  assert.ok(hasRun(b,"salutem aeternam"), b.id);
  assert.equal(rich(b).match(/data-entity="eternal-salvation"/g)?.length, 1, b.id);
}

// Recover visible text and the full extent of each link, including nested markup.
// A line-end sign added by Lines has no counterpart in the continuous reading.
function inspect(html) {
  let text = "";
  const stack = [], controls = [], breaks = [], boundaries = new Set();
  for (const token of html.match(/<[^>]+>|[^<]+/g)) {
    if (!token.startsWith("<")) {
      text += token.replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"')
        .replace(/&#39;/g,"'").replace(/&amp;/g,"&");
      boundaries.add(text.length);
    } else if (token.startsWith("</")) {
      const {tag,control} = stack.pop();
      assert.equal(token, "</" + tag + ">");
      if (control) control.end = text.length;
    } else if (token === "<br>") {
      breaks.push(text.length);
    } else {
      const id = token.match(/data-(?:entity|ref)="([^"]+)"/)?.[1];
      const control = id && {id,start:text.length};
      if (control) {
        assert.match(token,/role="button"/);
        assert.match(token,/tabindex="0"/);
        controls.push(control);
      }
      stack.push({tag:token.match(/^<(\w+)/)[1],control});
    }
  }
  assert.equal(stack.length, 0);
  return {text,controls,breaks,boundaries};
}

for (const b of passages) {
  const links = [...b.mentions,...(b.links || [])].sort((a,b) => a.start-b.start);
  const expected = links.map(l => ({id:l.entity || l.id, start:l.start, end:l.end}));
  const ranges = links.map(l => [l.start+1,l.end-1]);
  for (const lined of [false,true]) {
    const reading = lined && b.originalText ? b.originalText : b.text;
    const prefix = lined && b.preceding ? b.startOfWord.length+1 : 0;
    const controls = expected.map(({id,start,end}) => ({id,start:start+prefix,end:end+prefix}));
    for (const italic of [false,true]) {
      for (const marks of [[],ranges]) {
        const html = rich(b,{lined,italic,ranges:marks,hitOffset:marks[0]?.[0]});
        const where = b.id + JSON.stringify({lined,italic,marks:marks.length});
        const parsed = inspect(lined ? html.replaceAll("¬<br>","<br>").replace(/¬$/,"") : html);
        if (lined) {
          assert.deepEqual(parsed.breaks,b.lines.slice(1).map(line => line[0]+prefix),where);
          assert.equal(html.match(/¬<br>/g)?.length || 0,b.lines.slice(1).filter(l => l[3]).length,where);
          if (b.continuation) assert.ok(html.endsWith("¬"),where);
        } else if (!marks.length) {
          for (const [offset,,,joined] of b.lines) {
            if (joined && offset) assert.ok(!parsed.boundaries.has(offset),where+" split word at "+offset);
          }
          if (b.continuation) assert.ok(!parsed.boundaries.has(b.originalText.length),where+" page join");
        }
        assert.equal(parsed.text,reading,where);
        assert.deepEqual(parsed.controls,controls,where);
        if (marks.length) assert.match(html,/<mark class="current-hit">/,where);
      }
    }
    assert.deepEqual(inspect(rich(b,{lined,links:false})).controls,[],b.id);
  }
}
console.log("Verified continuous words, link extents, search marks and printed lines across " +
  passages.length + " blocks.");
