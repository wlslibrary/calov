/* Run after the Review 3 web build, using Node 22+ and jsdom.
   NODE_PATH=/path/to/node_modules node tests/review3.cjs [build-private/review-3] [--full]
   --full follows every question and correction in both languages.
   Uses only the local site's HTML and its versioned JSON files. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {JSDOM, VirtualConsole} = require('jsdom');
const full = process.argv.includes('--full');
const root = path.resolve(process.argv.slice(2).find(x => x !== '--full') || path.join(__dirname, '../build-private/review-3'));
const mounts = new Map([[1, '/'], [2, '/v02/'], [3, '/v03/']]);
const destinations = new Map(), parallels = [];
const totals = new Map([
  // Latin links, English links, indexed questions, printed corrections.
  [1, [3612, 3611, 107, 38]],
  [2, [2674, 2673, 75, 108]],
  [3, [307, 307, 73, 0]]
]);

async function verify(volume, mount) {
  const dir = path.join(root, 'v' + String(volume).padStart(2, '0'));
  const site = path.join(dir, 'site');
  const {work:w, passages, authorities} = JSON.parse(fs.readFileSync(path.join(dir, 'volume-data.json')));
  assert.equal(w.volume, volume);
  assert.ok(w.review3);
  const byId = new Map(passages.map(b => [b.id, b]));
  const english = new Map(w.translations.flatMap(t => t.ids.map(id => [id, t.text])));
  for (const b of passages) destinations.set(mount + '#' + b.id, b.seq);
  for (const a of authorities) {
    for (const x of a.crossVolume || []) {
      assert.notEqual(x.volume, volume);
      assert.equal(x.href, mounts.get(x.volume) + '#' + x.target);
      parallels.push(x);
    }
  }

  const errors = [], requests = new Set();
  let stalePart = false;
  const vc = new VirtualConsole();
  vc.on('error', e => errors.push(e));
  vc.on('jsdomError', e => { if (e.type !== 'css-parsing') errors.push(e) });
  const dom = new JSDOM(fs.readFileSync(path.join(site, 'index.html'), 'utf8'), {
    url: 'https://reader.invalid' + mount, runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(win) {
      Object.assign(win, {Blob, Response, DecompressionStream, TextEncoder, TextDecoder,
        matchMedia: () => ({matches:false}), CSS:{escape:x => x}});
      Object.assign(win.HTMLElement.prototype, {scrollTo(){}, scrollIntoView(){}});
      Object.assign(win.HTMLDialogElement.prototype, {close(){this.open=false}, showModal(){this.open=true}});
      win.URL.createObjectURL = () => 'blob:sample';
      win.URL.revokeObjectURL = () => {};
      win.fetch = async (url, options) => {
        try {
          assert.equal(options.credentials, 'same-origin');
          assert.ok(url.startsWith(w.base), url);
          const asset = url.slice(w.base.length);
          assert.match(asset, /^(part-\d+|authorities)\.json$/);
          requests.add(asset);
          if (stalePart) {
            stalePart = false;
            return new Response(JSON.stringify({revision:'outdated'}));
          }
          return new Response(fs.readFileSync(path.join(site, url)));
        } catch (error) {
          errors.push(error);
          throw error;
        }
      };
    }
  });
  const win = dom.window, doc = win.document;
  const el = id => doc.getElementById(id);
  const all = selector => [...doc.querySelectorAll(selector)];
  const check = () => { if (errors.length) throw errors[0] };
  async function until(ready, label) {
    const timeout = Date.now() + 20000;
    for (;;) {
      check();
      if (ready()) return;
      assert.ok(Date.now() < timeout, 'Volume ' + volume + ' timed out waiting for ' + label);
      await new Promise(resolve => setImmediate(resolve));
    }
  }
  const settled = () => !el('app').hasAttribute('aria-busy');
  async function at(id) {
    await until(() => settled() && win.location.hash === '#' + id && doc.querySelector('[data-en="' + id + '"]'), id);
    assert.ok(doc.querySelector('[data-b="' + id + '"]'), 'Latin target ' + id);
  }
  async function jump(id) {
    win.history.pushState({}, '', '#' + id);
    win.dispatchEvent(new win.PopStateEvent('popstate'));
    await until(settled, id);
  }

  const question = passages.find(b => b.links?.some(r => r.pageDiscrepancy));
  const discrepancy = question.links.find(r => r.pageDiscrepancy);
  async function testLazyLoading() {
    // Simulate an old packet under a new revision. Neither language should
    // be visible on the new page until a complete, fresh pair is available.
    stalePart = true;
    await jump(question.id);
    assert.ok(el('retryPage'), 'stale packet rejected');
    assert.ok(!doc.querySelector('[data-ref="' + discrepancy.id + '"]'));
    el('retryPage').click();
    await at(question.id);
    assert.equal(all('[data-ref="' + discrepancy.id + '"]').length, 2);
    assert.ok(!requests.has('authorities.json'));
    await roundTrip('translated', question, discrepancy);
    assert.ok(!requests.has('authorities.json'));
  }

  async function testSearch() {
    // A hit inside a proposed correction must highlight the printed number
    // without splitting the reference button or changing its destination.
    const digits = String(discrepancy.page);
    for (const [lang, pane] of [['la','article'], ['en','translated']]) {
      const ref = lang === 'la' ? discrepancy : question.englishLinks.find(r => r.id === discrepancy.id);
      const text = lang === 'la' ? question.text : english.get(question.id);
      const offset = text.indexOf(digits, ref.start);
      assert.ok(offset >= ref.start && offset < ref.end);
      el('search').click();
      el('term').value = digits;
      el('scope').value = 'index';
      el('language').value = lang;
      el('language').dispatchEvent(new win.Event('change'));
      check();
      const result = doc.querySelector('[data-hit="' + question.id + '"][data-offset="' + offset + '"]');
      assert.ok(result, 'printed ' + digits + ' in ' + lang);
      result.click();
      await at(question.id);
      const reference = '#' + pane + ' [data-ref="' + discrepancy.id + '"]';
      const mark = '#' + pane + ' mark.current-hit';
      assert.equal(all(reference).length, 1);
      assert.equal(doc.querySelector(reference + ' mark.current-hit').textContent, digits);
      el('display').click();
      el('tags').click();
      assert.equal(all('[data-ref]').length, 0);
      assert.equal(doc.querySelector(mark).textContent, digits);
      el('tags').click();
      el('done').click();
      assert.equal(all(reference).length, 1);
      doc.querySelector(reference + ' mark.current-hit').click();
      assert.ok(el('panel').textContent.includes(discrepancy.note));
      el('compare').click();
      await at(discrepancy.target);
      el('return').click();
      await at(question.id);
    }
  }

  async function testIndex() {
    el('browse').click();
    await until(() => el('indexQuery'), 'authority index');
    assert.ok(requests.has('authorities.json'));
    const query = value => {
      el('indexQuery').value = value;
      el('indexQuery').dispatchEvent(new win.Event('input'));
      check();
    };
    const withheld = authorities.filter(a => a.withheld);
    assert.ok(withheld.length);
    for (const a of withheld) {
      query(a.label);
      assert.ok(!doc.querySelector('[data-record="' + a.id + '"]'), a.id);
    }
    for (const kind of ['Concept', 'Person', 'Scripture']) {
      const a = authorities.find(a => a.kind === kind && a.crossVolume?.length && !a.withheld);
      assert.ok(a, kind);
      query(a.label);
      const row = doc.querySelector('[data-record="' + a.id + '"]');
      assert.ok(row, a.id);
      assert.match(row.textContent, /Across volumes/);
      row.click();
      await until(() => el('allIndex'), a.id);
      assert.deepEqual(all('#panel .parallels a').map(r => r.getAttribute('href')), a.crossVolume.map(x => x.href));
      assert.ok(el('hits').textContent.trim());
      el('allIndex').click();
    }
    el('printed').click();
    const first = w.pages.find(p => p.part === 'index');
    await until(() => settled() && first.blocks.includes(win.location.hash.slice(1)), 'printed index');
  }

  async function testGlossary() {
    assert.ok(w.readingTerms.length);
    for (const [i, term] of w.readingTerms.entries()) {
      el('enInfo').click();
      const buttons = all('#panel [data-term]');
      assert.equal(buttons.length, w.readingTerms.length);
      assert.equal(buttons[i].dataset.term, term.id);
      assert.equal(buttons[i].textContent, term.term + ' · ' + term.english);
      assert.ok(el('panel').textContent.includes(term.note));
      assert.equal(byId.get(term.id).seq, term.seq);
      buttons[i].click();
      await at(term.id);
    }
  }

  async function roundTrip(pane, b, link) {
    if (win.location.hash !== '#' + b.id) await jump(b.id);
    await at(b.id);
    const node = doc.querySelector('#' + pane + ' [data-ref="' + link.id + '"]');
    assert.ok(node, pane + ' ' + link.id);
    if (pane === 'article') {
      node.dispatchEvent(new win.KeyboardEvent('keydown', {key:'Enter', bubbles:true, cancelable:true}));
    } else node.click();
    check();
    assert.equal(el('dialogTitle').textContent, link.kind === 'erratum' ? 'Printed correction' :
      link.question ? 'Indexed question' : 'Printed index reference');
    assert.ok(el('panel').textContent.includes(link.note), link.id);
    if (link.reading) assert.ok(el('panel').textContent.includes(link.reading), link.id);
    el('compare').click();
    await at(link.target);
    assert.equal(el('return').hidden, false);
    el('return').click();
    await at(b.id);
    assert.ok(el('return').hidden);
  }

  async function testPages() {
    let latin = 0, translated = 0, questions = 0, corrections = 0, notes = 0;
    const samples = new Map();
    for (const p of w.pages) {
      const blocks = p.blocks.map(id => byId.get(id));
      const la = [], en = [], review = [];
      for (const b of blocks) {
        for (const c of b.scriptureChecks || []) {
          review.push(c.form + ' · ' + c.reason + (c.proposal ? ' ' + c.proposal : ''));
        }
        if (b.divisionReview) review.push('Word division · ' + b.divisionReview);
        if (b.locatorReview) review.push('Printed reference · ' + b.locatorReview);
        for (const link of b.links || []) {
          const target = byId.get(link.target);
          assert.ok(target, link.id);
          la.push([link.id, b.text.slice(link.start, link.end)]);
          if (link.question) questions++;
          if (link.kind === 'erratum') corrections++;
          const aligned = b.englishLinks?.some(r => r.id === link.id);
          if (link.question || link.kind === 'erratum') assert.ok(aligned, link.id);
          if (aligned) {
            const follow = full && (link.question || link.kind === 'erratum');
            const key = link.pageDiscrepancy || follow ? link.id : link.question ? 'question' :
              link.kind === 'erratum' ? 'erratum-' + target.role : link.reading ? 'reading' : 'index';
            if (!samples.has(key)) samples.set(key, [b, link]);
          }
        }
        for (const r of b.englishLinks || []) en.push([r.id, english.get(b.id).slice(r.start, r.end)]);
      }
      if (!la.length && !review.length && !p.aiTranscription && !p.suppliedCatchword) continue;
      await jump(p.id);
      for (const [pane, expected] of [['article', la], ['translated', en]]) {
        const where = volume + ' leaf ' + p.seq + ' ' + pane;
        const nodes = all('#' + pane + ' [data-ref]');
        assert.equal(nodes.length, expected.length, where);
        nodes.forEach((n,i) => assert.deepEqual([n.dataset.ref, n.textContent], expected[i], where + ' #' + i));
        assert.deepEqual(all('#' + pane + ' details.editorNotes li').map(n => n.textContent), review, where);
        if (p.aiTranscription) assert.match(el(pane).textContent, /Human review required/, where);
        if (p.suppliedCatchword) assert.match(el(pane).textContent, /supplied by AI/, where);
      }
      latin += la.length;
      translated += en.length;
      notes += review.length;
    }
    assert.deepEqual([latin, translated, questions, corrections], totals.get(volume));
    assert.ok(notes);
    for (const [b, link] of samples.values()) {
      for (const pane of ['article', 'translated']) await roundTrip(pane, b, link);
    }
    console.log(w.volumeLabel, {latin, translated, questions, corrections, notes, roundTrips:2*samples.size+3});
  }

  try {
    await at(w.openingPassage);
    el('volumes').click();
    assert.match(el('panel').textContent, /Review 3/);
    assert.deepEqual(all('#panel a.row').map(n => n.getAttribute('href')), [...mounts.values()].filter(x => x !== mount));
    el('close').click();
    el('layout').click();
    doc.querySelector('[data-mode=tfe]').click();
    for (const pane of ['fac', 'translation', 'latin']) assert.ok(!el(pane).hidden);
    el('next').click();
    await until(() => settled() && w.pages[w.opening].blocks.includes(win.location.hash.slice(1)), 'next leaf');
    el('prev').click();
    await at(w.openingPassage);
    await testLazyLoading();
    await testIndex();
    await testSearch();
    await testGlossary();
    await testPages();
    el('home').click();
    await at(w.openingPassage);
    check();
  } finally {
    win.close();
  }
}

(async () => {
  for (const [volume, mount] of mounts) await verify(volume, mount);
  for (const x of parallels) assert.equal(destinations.get(x.href), x.seq, x.href);
  console.log('Verified', parallels.length, 'cross-volume example destinations.');
})().catch(e => { console.error(e); process.exitCode = 1 });
