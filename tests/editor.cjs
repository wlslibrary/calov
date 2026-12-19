/* NODE_PATH=/path/to/node_modules node tests/editor.cjs [path/to/queue.json]
   No network, user data or built release needed for the regression tests. */
'use strict';
const {JSDOM} = require('jsdom');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const asset = name => fs.readFileSync(path.join(__dirname, '../editor', name), 'utf8');
const wait = () => new Promise(resolve => setImmediate(resolve));
const updated = '2026-12-19T12:00:00Z';
const first = {
  id:'a', fingerprint:'abc', vol:2, leaf:549, printed:'530', kind:'Possible gaps', note:true,
  title:'Compare pp. 530–531', details:['Check cōpia', '<img src="bad">'], group:'check',
  anchor:'cal-v2-x0549-03', url:'/v02/#cal-v2-x0549-03', other:'/v02/#cal-v2-x0550-03',
  file:'v02/tables/word-divisions.csv', record:10, priority:0
};
const checks = [first, {...first, id:'b', fingerprint:'def', vol:1, kind:'Scripture', title:'Citation',
  anchor:'p', url:'/#p', other:'https://external.invalid/', note:false}, ...Array.from({length:12},
  (_,i) => ({...first, id:'r'+i, title:'Row '+i, vol:4, note:false})),
  {...first, id:'c', vol:3, group:'routine', note:false, title:'Correction', anchor:'', url:'', other:''}];

async function setup(queue, api) {
  const dom = new JSDOM(asset('index.html'), {url:'https://edition.invalid/editor/', runScripts:'outside-only'});
  const w = dom.window;
  const $ = id => w.document.getElementById(id);
  const set = (id, value) => {
    $(id).value = value;
    $(id).dispatchEvent(new w.Event(['query','note'].includes(id) ? 'input' : 'change'));
  };
  w.confirm = () => false;
  w.fetch = async (url, init) => {
    assert.equal(init.cache, 'no-store');
    if (url === '/editor/queue.json') return Response.json(queue);
    assert.equal(url, '/editor/decisions');
    return api(init);
  };
  assert.equal(w.document.querySelector('script:not([src]),style,[style],[onclick]'), null);
  w.eval(asset('app.js'));
  await wait();
  return {w, $, set};
}

async function test() {
  let db = {version:'', items:{b:{status:'resolved', note:'Previous check', fingerprint:'old', updated}}};
  let fail = 403, exportFile, payload;
  const {w, $, set} = await setup(checks, init => {
    if (fail) return new Response('', {status:fail});
    if (init.method === 'POST') {
      assert.equal(init.headers['Content-Type'], 'application/json');
      assert.equal(init.headers['X-Calov-Editor'], '1');
      payload = JSON.parse(init.body);
      if (payload.version !== db.version) return new Response('', {status:409});
      const {id, status, fingerprint, note} = payload;
      db.items[id] = {status, note, updated, fingerprint};
      db.version += 'v';
    }
    return Response.json(db);
  });
  assert.equal($('work').hidden, true);
  assert.equal($('retry').hidden, false);
  fail = 0;
  $('retry').click();
  await wait();
  assert.equal($('work').hidden, false);
  assert.equal($('result').textContent, '14 checks');
  assert.equal($('title').textContent, first.title);
  assert.equal($('source').textContent, 'v02/tables/word-divisions.csv · record 10 · cal-v2-x0549-03');
  assert.equal($('evidence').children.length, 2);
  assert.equal($('evidence').querySelector('img'), null);
  assert.equal($('reader').hash, '#cal-v2-x0549-03');
  assert.equal($('compare').hash, '#cal-v2-x0550-03');
  assert.equal($('edit').getAttribute('href'), '/editor/text/?volume=2&passage=cal-v2-x0549-03');
  assert.equal($('progress').value, 0);
  $('next').click();
  assert.equal($('position').textContent, '13 of 14');
  $('prev').click();
  $('forward').click();
  assert.equal($('title').textContent, 'Citation');
  assert.equal($('compare').hidden, true);
  assert.equal($('state').value, 'open');
  assert.match($('changed').textContent, /Previous check/);
  set('vol','4');
  assert.equal($('result').textContent, '12 checks');
  assert.match($('location').textContent, /Volume IV/);
  set('vol','');
  set('scope','routine');
  assert.equal($('reader').pathname, '/v03/');
  assert.equal($('edit').getAttribute('href'), '/editor/text/?volume=3');
  set('scope','note');
  assert.equal($('result').textContent, '1 check');
  set('query','COPIA');
  assert.equal($('result').textContent, '1 check');
  set('query','absent');
  assert.equal($('empty').hidden, false);
  $('reset').click();
  set('kind','Scripture');
  assert.equal($('result').textContent, '1 check');
  $('reset').click();
  set('status','open');
  set('state','resolved');
  set('note','My draft');
  $('forward').click();
  set('query','Row');
  assert.equal($('query').value, '');
  assert.equal($('title').textContent, first.title);
  assert.equal(w.dispatchEvent(new w.Event('beforeunload', {cancelable:true})), false);
  fail = 503;
  $('save').click();
  await wait();
  assert.match($('feedback').textContent, /Save failed/);
  assert.equal($('note').value, 'My draft');
  fail = 0;
  db.items.a = {status:'deferred', fingerprint:'abc', note:'Newer change', updated};
  db.version = 'new';
  $('save').click();
  await wait();
  assert.equal($('conflict').hidden, false);
  assert.match($('latest').textContent, /Newer change/);
  assert.equal($('save').disabled, true);
  $('keep').click();
  assert.equal($('note').value, 'My draft');
  $('save').click();
  await wait();
  assert.deepEqual(payload, {version:'new', id:'a', fingerprint:'abc', status:'resolved', note:'My draft'});
  assert.equal($('progress').value, 1);
  assert.equal($('title').textContent, 'Citation');
  set('status','resolved');
  assert.equal($('result').textContent, '1 check');
  assert.equal($('note').value, 'My draft');
  assert.equal(w.dispatchEvent(new w.Event('beforeunload', {cancelable:true})), true);
  set('note','Unpublished changes');
  w.URL.createObjectURL = blob => { exportFile = blob; return 'blob:test'; };
  w.URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = function () { assert.match(this.download, /decisions-.*\.json$/); };
  $('export').click();
  const text = await new Promise(resolve => {
    const reader = new w.FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsText(exportFile);
  });
  assert.deepEqual(JSON.parse(text), db);
  db.version = 'next';
  $('save').click();
  await wait();
  $('use').click();
  assert.equal($('note').value, 'My draft');
  w.close();
  console.log('Verified filters, navigation, anchor links, stale decisions, draft protection, conflicts, saves and export.');
}

async function release(file) {
  const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
  const {w, $, set} = await setup(rows, () => Response.json({version:'', items:{}}));
  assert.equal($('work').hidden, false);
  for (const scope of ['check','routine','note','all']) {
    set('scope',scope);
    const expected = rows.filter(r => scope === 'all' || (scope === 'note' ? r.note : r.group === scope));
    assert.equal($('result').textContent, expected.length.toLocaleString('en-US') + ' checks');
    if (expected.length) assert.equal($('title').textContent, expected[0].title);
  }
  w.close();
  console.log('Verified dashboard with ' + rows.length + ' release checks.');
}
test().then(() => process.argv[2] && release(process.argv[2])).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
