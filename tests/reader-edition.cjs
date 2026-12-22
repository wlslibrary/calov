/* NODE_PATH=/path/to/node_modules node tests/reader-edition.cjs [build-private/reading]
 * Exercise the built reading edition. Only /edition.json is synthesized.
 * No requests leave jsdom, and the tests never write to the release. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {JSDOM, VirtualConsole} = require('jsdom');
const root = path.resolve(process.argv[2] || path.join(__dirname, '../build-private/reading'));
const json = (...parts) => JSON.parse(fs.readFileSync(path.join(...parts)));
const catalog = json(root, 'internal', 'catalog.json');
const queue = json(root, 'internal', 'queue.json');
const edition = {version:'abcdef0123456789'.repeat(4), bases:{}, compiled:[]};
const version = edition.version.slice(0, 12);
const marker = {la:'Testumlectionis', en:'Readingeditiontest'};
const forbidden = /\b(?:review 3|review edition|review copy|private review|editorial (?:review|approval|handbook|dashboard)|human (?:review|verification) required|approval pending|awaiting review|editor accepted|proposed identifications for review|AI draft|English drafts|English · (?:draft|accepted)|verify (?:the|each|it)|check (?:the wording|these proposals|against the scan)|dashboard)\b/i;

function fixture({volume, base, pages, chunkSize}) {
  const site = path.join(root, 'v' + String(volume).padStart(2, '0'), 'site');
  const html = fs.readFileSync(path.join(site, 'index.html'), 'utf8');
  const {work:w} = JSON.parse(html.match(/<script [^>]*id="records"[^>]*>([\s\S]*?)<\/script>/)[1]);
  const mount = volume === 1 ? '/' : '/v' + String(volume).padStart(2, '0') + '/';
  assert.equal(w.volume, volume);
  assert.equal(w.audience, 'reader');
  assert.equal(mount + w.base, base);
  assert.equal(w.chunkSize, chunkSize);
  assert.equal(w.pages.length, pages.length);
  assert.ok(!w.handbook && !w.sourceReview);
  edition.bases[volume] = w.revision;
  const affected = new Set(queue.filter(c => c.vol === volume && c.leaf).map(c => c.leaf));
  assert.ok(affected.size);
  const links = new Map();
  const examples = new Map();
  let latin = 0, english = 0;
  for (let i = 0; i < Math.ceil(pages.length / chunkSize); i++) {
    const {items, translations, revision} = json(site, w.base, 'part-' + i + '.json');
    assert.equal(revision, w.revision);
    for (const [j, b] of items.entries()) {
      const t = translations[j];
      assert.equal(t.ids[0], b.id);
      for (const key of ['divisionReview', 'scriptureChecks', 'locatorReview']) assert.ok(!(key in b), b.id);
      assert.doesNotMatch(t.note || '', forbidden, t.id);
      if (b.links?.length) {
        affected.add(b.seq);
        const refs = links.get(b.seq) || {la:[], en:[]};
        for (const r of b.links) {
          assert.doesNotMatch(r.note || '', forbidden, r.id);
          refs.la.push([r.id, b.text.slice(r.start, r.end)]);
          if (r.kind === 'erratum' && !examples.has('erratum')) examples.set('erratum', {b, r});
          if (r.pageDiscrepancy && !examples.has('question')) examples.set('question', {b, r});
        }
        for (const r of b.englishLinks || []) refs.en.push([r.id, t.text.slice(r.start, r.end)]);
        links.set(b.seq, refs);
        latin += b.links.length;
        english += b.englishLinks?.length || 0;
      }
      // One inline and one dynamically loaded passage. Append unique words so
      // existing link offsets remain correct and both languages can be searched.
      if (b.id === w.openingPassage || examples.get('question')?.b === b) {
        edition.compiled.push({
          baseLatin:b.text, baseEnglish:t.text,
          block:{...b, text:b.text + ' ' + marker.la},
          translation:{...t, text:t.text + ' ' + marker.en}
        });
      }
    }
  }
  const edits = edition.compiled.filter(row => row.block.volume === volume);
  assert.equal(edits.length, 2);
  assert.equal(edits[0].block.id, w.openingPassage);
  assert.ok(examples.has('question'));
  if (w.pages.some(p => p.part === 'errata')) assert.ok(examples.has('erratum'));
  assert.equal(latin, w.counts.links);
  assert.ok(english > 0);
  const authorities = json(site, w.base, 'authorities.json').items;
  for (const a of authorities) {
    assert.ok(!a.withheld, a.id);
    assert.doesNotMatch(a.info || '', forbidden, a.id);
  }
  const shared = authorities.find(a => a.kind === 'Concept' && a.crossVolume?.length);
  assert.ok(shared);
  for (const p of w.pages) {
    if (p.aiTranscription || p.suppliedCatchword) affected.add(p.seq);
    const fallback = path.join(site, 'read', String(p.seq).padStart(4, '0') + '.html');
    const text = fs.readFileSync(fallback, 'utf8');
    assert.ok(!forbidden.test(text), 'Review prompt in ' + fallback);
    assert.ok(!text.includes('href="/editor'), 'Editorial link in ' + fallback);
  }
  return {site, html, w, mount, affected, edits, examples, links, shared, latin, english};
}

async function run({site, html, w, mount, affected, edits, examples, links, shared, latin, english}) {
  const errors = [], downloads = [];
  let requests = 0;
  const vc = new VirtualConsole();
  vc.on('error', e => errors.push(e));
  vc.on('jsdomError', e => { if (e.type !== 'css-parsing') errors.push(e) });
  const dom = new JSDOM(html, {
    url:'https://reader.invalid' + mount, runScripts:'dangerously', pretendToBeVisual:true, virtualConsole:vc,
    beforeParse(win) {
      Object.assign(win, {Blob, Response, DecompressionStream, TextEncoder, TextDecoder,
        matchMedia:() => ({matches:false}), CSS:{escape:x => x}});
      Object.assign(win.HTMLElement.prototype, {scrollTo(){}, scrollIntoView(){}});
      Object.assign(win.HTMLDialogElement.prototype, {close(){this.open=false}, showModal(){this.open=true}});
      let blob;
      win.URL.createObjectURL = b => { blob = b; return 'blob:download' };
      win.URL.revokeObjectURL = () => {};
      win.HTMLAnchorElement.prototype.click = function() {
        downloads.push({name:this.download, href:this.getAttribute('href'), blob});
      };
      win.fetch = async (url, options) => {
        try {
          assert.equal(options.credentials, 'same-origin');
          if (url === '/edition.json') {
            assert.equal(options.cache, 'no-store');
            requests++;
            return new Response(JSON.stringify(edition));
          }
          assert.ok(url.startsWith(w.base), url);
          assert.match(url.slice(w.base.length), /^(part-\d+|authorities)\.json$/);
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
  function clean(node, label) {
    check();
    const hit = node.textContent.match(forbidden);
    assert.ok(!hit, label + ' contains ' + hit?.[0]);
    assert.ok(!node.querySelector('.editorNotes,.reviewState,[href*="/editor"],[href*="handbook"]'), label);
    for (const item of node.querySelectorAll('[title],[aria-label]')) {
      assert.doesNotMatch(item.title || '', forbidden, label);
      assert.doesNotMatch(item.getAttribute('aria-label') || '', forbidden, label);
    }
  }
  async function until(ready, label) {
    const deadline = Date.now() + 20000;
    for (;;) {
      check();
      if (ready()) break;
      assert.ok(Date.now() < deadline, w.volumeLabel + ' timed out waiting for ' + label);
      await new Promise(resolve => setImmediate(resolve));
    }
  }
  const settled = () => !el('app').hasAttribute('aria-busy');
  async function at(id) {
    await until(() => settled() && win.location.hash === '#' + id && doc.querySelector('[data-en="' + id + '"]'), id);
    assert.ok(doc.querySelector('[data-b="' + id + '"]'), id);
  }
  async function jump(id) {
    win.history.pushState({}, '', '#' + id);
    win.dispatchEvent(new win.PopStateEvent('popstate'));
    await until(settled, id);
  }
  function open(id) {
    el(id).click();
    clean(el('modal'), id);
  }
  async function testSearch() {
    for (const [lang, pane] of [['la', 'article'], ['en', 'translated']]) {
      open('search');
      await until(() => el('term'), 'search');
      el('term').value = marker[lang];
      el('language').value = lang;
      el('language').dispatchEvent(new win.Event('change'));
      clean(el('modal'), 'search results');
      const hits = all('[data-hit]');
      assert.deepEqual(hits.map(n => n.dataset.hit), edits.map(row => row.block.id));
      el('export').click();
      const exported = JSON.parse(await downloads.pop().blob.text());
      assert.equal(exported.correctionVersion, version);
      assert.ok(exported.items.every(r => r.text.includes(marker[lang])));
      hits[1].click();
      await at(edits[1].block.id);
      assert.equal(doc.querySelector('#' + pane + ' mark.current-hit').textContent, marker[lang]);
      open('return');
      assert.equal(el('term').value, marker[lang]);
      el('close').click();
    }
  }
  async function testDialogs() {
    for (const id of ['volumes', 'jump', 'layout', 'display', 'about', 'guide', 'enInfo', 'cite']) open(id);
    open('citeEn');
    assert.ok(el('citation').value.includes(version));
    el('csl').click();
    const [citation] = JSON.parse(await downloads.pop().blob.text());
    assert.ok(citation.edition.includes(version) && citation.note.includes(version));
    open('about');
    if (w.provider === 'Göttingen') {
      assert.equal(doc.querySelector('#panel .image-credit').textContent, 'Provided by: Göttingen State and University Library');
      assert.ok(doc.querySelector('#panel a[href="https://creativecommons.org/publicdomain/mark/1.0/"]'));
      assert.ok(el('panel').textContent.includes(w.shelfmark));
      const purl = 'https://resolver.sub.uni-goettingen.de/purl?PPN' + ['787615269','787619213','787620203'][w.volume-1];
      assert.equal(w.shelfmark, '8 TH TH I, 476/39:' + w.volume);
      assert.equal(el('scanCredit').href, purl);
      assert.equal(el('scanCredit').textContent, 'SUB Göttingen · ' + w.shelfmark);
      assert.equal(doc.querySelector('#panel .source-purl').href, purl);
      assert.ok(el('panel').textContent.includes('public domain'));
      assert.equal(citation.archive_location, w.shelfmark);
      assert.ok(citation.archive.includes('SUB Göttingen') && citation.note.includes(w.shelfmark));
      const volumes = all('#panel .gdz-volumes div a');
      assert.deepEqual(volumes.map(a => a.textContent), 'I II III IV V VI VII VIII IX X XI XII'.split(' ').map(r => 'Volume ' + r));
      assert.equal(new Set(volumes.map(a => a.href)).size, 12);
      assert.ok(volumes.every((a,i) => a.relList.contains('noopener') && ([4,5].includes(i) || a.href.startsWith('https://resolver.sub.uni-goettingen.de/purl?PPN'))));
      for (const [index, scan] of [[4, 37], [5, 449]]) {
        const url = new URL(volumes[index].href);
        assert.equal(url.pathname, '/de/id/PPN787622354');
        assert.deepEqual(JSON.parse(url.searchParams.get('tify')).pages, [scan]);
      }
    }
    for (const [button, file] of [['masterDownload','source.xml'], ['englishXMLDownload','translation.en.xml']]) {
      assert.match(el(button).textContent, /Base/);
      el(button).click();
      assert.equal(downloads.pop().href, w.base + file);
      assert.ok(fs.existsSync(path.join(site, w.base, file)));
    }
    open('terms');
    assert.equal(all('[data-term]').length, w.readingTerms.length);
    open('browseNotes');
    await until(() => el('noteQuery'), 'translator notes');
    clean(el('modal'), 'translator notes');
    const first = doc.querySelector('[data-note-target]');
    first.click();
    await at(first.dataset.noteTarget);
    doc.querySelector('[data-tn="' + first.dataset.noteTarget + '"]').click();
    clean(el('modal'), 'individual note');
    open('browse');
    await until(() => el('indexQuery'), 'index');
    el('indexQuery').value = shared.label;
    el('indexQuery').dispatchEvent(new win.Event('input'));
    clean(el('modal'), 'index matches');
    doc.querySelector('[data-record="' + shared.id + '"]').click();
    clean(el('modal'), 'shared concept');
    assert.deepEqual(all('#panel .parallels a').map(n => n.getAttribute('href')), shared.crossVolume.map(x => x.href));
    el('close').click();
  }
  async function testPages() {
    for (const seq of affected) {
      const page = w.pages[seq-1];
      await jump(page.id);
      const refs = links.get(seq);
      for (const [pane, lang] of [['article','la'], ['translated','en']]) {
        const label = w.volumeLabel + ' leaf ' + seq + ' ' + lang;
        clean(el(pane), label);
        const actual = all('#' + pane + ' [data-ref]').map(n => [n.dataset.ref, n.textContent]);
        assert.deepEqual(actual, refs?.[lang] || [], label);
      }
    }
    for (const {b, r} of examples.values()) {
      await jump(b.id);
      for (const pane of ['article','translated']) {
        doc.querySelector('#' + pane + ' [data-ref="' + r.id + '"]').click();
        clean(el('modal'), r.id);
        el('compare').click();
        await at(r.target);
        el('return').click();
        await at(b.id);
      }
    }
  }
  try {
    await at(w.openingPassage);
    clean(el('fallback'), 'opening fallback');
    clean(el('app'), 'reader home');
    for (const row of edits) {
      await jump(row.block.id);
      await at(row.block.id);
      assert.ok(el('article').textContent.includes(marker.la));
      assert.ok(el('translated').textContent.includes(marker.en));
    }
    await testSearch();
    await testDialogs();
    await testPages();
    open('about');
    el('allData').click();
    const data = JSON.parse(await downloads.pop().blob.text());
    assert.equal(data.work.correctionVersion, version);
    assert.equal(data.passages.length, w.counts.passages);
    for (const row of edits) {
      assert.equal(data.passages.find(b => b.id === row.block.id).text, row.block.text);
      assert.equal(data.work.translations.find(t => t.ids[0] === row.block.id).text, row.translation.text);
    }
    assert.equal(requests, 1, 'one published version per tab');
    check();
    console.log(w.volumeLabel, {leaves:affected.size, latin, english, editedPassages:edits.length});
  } finally {
    win.close();
  }
}

(async () => {
  const volumes = catalog.map(fixture);
  assert.ok(volumes.length >= 3);
  for (const volume of volumes) await run(volume);
})().catch(error => { console.error(error); process.exitCode = 1 });
