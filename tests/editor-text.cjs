/* Node 22+, jsdom 26.1.0. Run node tests/editor-text.cjs [reader-release].
   Calls only injected responses and the local production text validator. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {JSDOM, VirtualConsole} = require('jsdom');
const read = name => fs.readFileSync(path.resolve(__dirname, '..', name), 'utf8');
const html = read('editor/text/index.html');
const checker = read('reader/corrections.js');
const script = read('editor/text/app.js');
const settle = () => new Promise(done => setImmediate(done));
const sample = (volume, roman) => {
  const id = 'cal-v' + volume;
  return {volume, roman, base:(volume === 1 ? '/' : '/v0' + volume + '/') + 'data/base/',
    chunkSize:2, pages:[
      {id:id+'-pb0001', seq:1, blocks:[], printed:'', label:'Flyleaf'},
      {id:id+'-pb0002', seq:2, blocks:[id+'-a',id+'-b'], printed:'1', label:'<svg onload="alert()">'},
      {id:id+'-pb0003', seq:3, blocks:[id+'-c'], printed:'2', label:'Chapter II'}
    ]};
};
const catalog = [sample(1,'I'),sample(2,'II'),sample(3,'III')];
const latin = 'Et verbum erat.';
const english = 'And the Word was.';
const proposed = 'And the Word existed.';
const edited = {volume:2,leaf:2,passage:'cal-v2-a',baseLatin:latin,baseEnglish:english,latin,english:proposed};
const other = {...edited, volume:1, passage:'cal-v1-a', english:'And there was the Word.'};
function edition(version, ...changes) { return {version, source:{format:1, changes}}; }
function section(url) {
  const v = catalog.find(row => url.startsWith(row.base));
  assert.ok(v, 'Unexpected request ' + url);
  const part = Number(url.slice(v.base.length).match(/^part-(\d+)\.json$/)[1]);
  const items = v.pages.filter(p => Math.floor((p.seq-1)/v.chunkSize) === part)
    .flatMap(p => p.blocks.map(id=>({id,seq:p.seq,volume:v.volume,part:'body',text:latin,lines:[[0]]})));
  const translations = items.map(b=>({id:'en-'+b.id,ids:[b.id],seq:b.seq,text:english,note:'<b>test</b>'}));
  return {items, translations};
}

async function setup(query, state = {}) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', error => errors.push(error));
  const dom = new JSDOM(html,{url:'https://edition.invalid/editor/text/'+query,
    runScripts:'outside-only',virtualConsole:vc});
  const w = dom.window;
  const $ = id => w.document.getElementById(id);
  assert.equal(w.document.querySelector('script:not([src]),style,[style],[onclick]'),null);
  w.HTMLDialogElement.prototype.showModal = function(){ this.open=true; };
  w.HTMLDialogElement.prototype.close = function(){ this.open=false; };
  w.TextEncoder = TextEncoder;
  w.URL.createObjectURL = blob => {
    state.download = blob;
    return 'blob:corrections';
  };
  w.URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = function() {
    assert.equal(this.href,'blob:corrections');
    state.filename = this.download;
  };
  w.navigator.clipboard = {writeText:async text => {state.clipboard = text;}};
  w.confirm = () => true;
  w.showOpenFilePicker = async () => [state.handle];
  const api = Object.assign(state,{
    live:state.live||edition('reader1'),remote:state.remote||edition('github1'),posts:[]
  });
  w.fetch = async (url, init) => {
    assert.equal(init.credentials, 'same-origin');
    assert.equal(init.cache, 'no-store');
    assert.equal(init.mode, 'same-origin');
    assert.equal(init.redirect, 'error');
    if (url === '/editor/publish') {
      assert.equal(init.method,'POST');
      assert.equal(init.headers['Content-Type'],'application/json');
      assert.equal(init.headers['X-Calov-Editor'],'1');
      const update = JSON.parse(init.body);
      api.posts.push(update);
      if (update.version !== api.live.version || update.github !== api.remote.version)
        return Response.json({error:'Version changed.'},{status:409});
      api.live = {...api.remote,version:'reader2'};
      return Response.json(api.live);
    }
    assert.ok(!init.body);
    if (url === '/edition.json') return Response.json(api.live);
    if (url === '/editor/catalog.json') return Response.json(api.catalog || catalog);
    if (url === '/editor/github') {
      if (api.offline) return Response.json({error:'GitHub unavailable.'},{status:503});
      return Response.json(api.remote);
    }
    return Response.json((api.part || section)(url));
  };
  w.eval(checker);
  w.eval(script);
  const set = (id, value) => {
    $(id).value = value;
    $(id).dispatchEvent(new w.Event($(id).tagName === 'SELECT' ? 'change':'input'));
  };
  async function click(id) { $(id).click(); await settle(); }
  function finish() { w.close(); assert.deepEqual(errors,[]); }
  await settle();
  assert.ok(!$('work').hidden, $('problem').textContent);
  return {w,$,set,click,api,finish};
}

async function test() {
  const {w,$,set,click,api,finish} = await setup('?volume=2&passage=cal-v2-a');
  assert.equal($('identifier').textContent,'cal-v2-a');
  assert.equal($('scan').getAttribute('src'),'/media/v02/0002/full.jpg');
  assert.equal($('reader').getAttribute('href'),'/v02/#cal-v2-a');
  assert.equal($('context').querySelector('svg'),null);
  assert.equal($('translator').querySelector('b'),null);
  await click('zoomIn');
  assert.equal($('viewer').dataset.zoom,'2');
  await click('fit');
  assert.equal($('viewer').dataset.zoom,'1');
  set('latin','Et verbum fuit.');
  set('english',proposed);
  assert.equal($('invalid').hidden,true, $('invalid').textContent);
  await click('preview');
  assert.equal($('comparison').querySelectorAll('.diff').length,2);
  assert.equal($('comparison').querySelectorAll('p')[3].textContent,proposed);
  await click('close');
  set('pick','cal-v2-b');
  await settle();
  assert.equal($('english').value,english);
  await click('next');
  assert.equal($('identifier').textContent,'cal-v2-c');
  await click('prev');
  assert.equal($('english').value,proposed);
  await click('reset');
  assert.equal($('english').value,english);
  set('english','<b>Never</b>');
  await click('save');
  assert.ok(!$('invalid').hidden && !$('review').open);
  set('english',proposed);
  // Someone else added an unrelated correction on main while this tab was open.
  api.remote = edition('github2',other);
  await click('save');
  assert.equal($('review').open,true,$('problem').textContent);
  await click('copy');
  const complete = JSON.parse(api.clipboard);
  assert.deepEqual(complete,{format:1,changes:[other,edited]});
  await click('download');
  assert.equal(api.filename,'corrections.json');
  assert.equal(api.download.type,'application/json');
  assert.equal(api.download.size,Buffer.byteLength(api.clipboard));
  assert.equal($('github').href,'https://github.com/wlslibrary/calov/edit/main/editions/calov-systema/corrections.json');
  let written;
  const disk = {name:'corrections.json',getFile:async () => ({text:async()=>JSON.stringify(api.remote.source)}),
    createWritable:async()=>({write:async body=>{written=body;},close:async()=>{}})};
  api.handle = {...disk,name:'other.json'};
  await click('checkout');
  assert.equal(written,undefined);
  api.handle = {...disk,getFile:async()=>({text:async()=>JSON.stringify(complete)})};
  await click('checkout');
  assert.equal(written,undefined);
  api.handle = disk;
  api.remote.version='github2-changed';
  await click('checkout');
  assert.equal(written,undefined);
  assert.match($('result').textContent,/GitHub has changed/);
  api.remote.version='github2';
  await click('checkout');
  assert.equal(written,api.clipboard);
  await click('close');
  await click('publish');
  assert.equal($('review').open,false);
  assert.match($('problem').textContent,/commit/);
  api.remote = {version:'github3',source:complete};
  await click('publish');
  assert.equal($('review').open,true);
  assert.equal($('comparison').children.length,2);
  assert.equal($('send').disabled,true);
  await click('send');
  assert.deepEqual(api.posts,[]);
  await click('agree');
  api.remote.version='github4';
  await click('send');
  assert.match($('result').textContent,/Version changed/);
  assert.equal(api.live.version,'reader1');
  await click('close');
  await click('publish');
  await click('agree');
  await click('send');
  assert.equal(api.live.version,'reader2');
  assert.equal($('review').open,false);
  assert.deepEqual(api.posts,[{version:'reader1',github:'github3'},{version:'reader1',github:'github4'}]);
  await click('revert');
  assert.equal($('english').value,english);
  await click('save');
  assert.deepEqual(JSON.parse($('json').value).changes,[other]);
  await click('close');
  set('code','cal-v1-pb0001');
  $('jumpId').requestSubmit();
  await settle();
  assert.equal($('empty').hidden,false);
  assert.equal($('reader').getAttribute('href'),'/#cal-v1-pb0001');
  set('leaf','3');
  $('jumpLeaf').requestSubmit();
  await settle();
  assert.equal($('identifier').textContent,'cal-v1-c');
  set('volume','3');
  await settle();
  assert.equal($('identifier').textContent,'cal-v3-a');
  assert.ok(w.location.search.includes('passage=cal-v3-a'));
  finish();
}
async function conflict() {
  const {api,$,click,set,finish} = await setup('#cal-v2-a',{offline:true,live:edition('old',other)});
  assert.match($('notice').textContent,/could not/);
  set('english',proposed);
  await click('save');
  assert.ok($('checkout').hidden && $('github').hidden);
  assert.deepEqual(JSON.parse($('json').value).changes,[other,edited]);
  await click('close');
  api.offline = false;
  api.remote = edition('changed',other,{...edited,english:'The Word was.'});
  await click('save');
  assert.equal($('review').open,false);
  assert.equal($('conflict').hidden,false);
  assert.equal($('english').value,proposed);
  await click('keep');
  await click('save');
  assert.deepEqual(JSON.parse($('json').value).changes,[other,edited]);
  await click('close');
  api.remote = edition('changedAgain',other);
  await click('refresh');
  assert.equal($('conflict').hidden,false);
  await click('take');
  assert.equal($('english').value,english);
  assert.deepEqual(api.posts,[]);
  finish();
}

async function built(root) {
  const json = file => JSON.parse(fs.readFileSync(path.join(root,file),'utf8'));
  const release = json('internal/catalog.json');
  const part = url => {
    const v = release.find(v=>url.startsWith(v.base));
    return json('v'+String(v.volume).padStart(2,'0')+'/site/'+url.slice(url.indexOf('data/')));
  };
  const {$,set,click,finish} = await setup('?volume=2&passage=cal-v2-x0535-04',{catalog:release,part});
  assert.equal($('leaf').value,'535');
  assert.match($('latin').value,/scientia media/);
  set('english',$('english').value.replace('Is there','Is there truly'));
  await click('save');
  assert.equal(JSON.parse($('json').value).changes[0].passage,'cal-v2-x0535-04');
  await click('close');
  for (const v of release) {
    const page = v.pages.find(p => p.blocks.length);
    set('code',page.blocks[0]);
    $('jumpId').requestSubmit();
    await settle();
    assert.equal($('identifier').textContent,page.blocks[0]);
    assert.equal($('reader').getAttribute('href'),v.base.split('data/')[0]+'#'+page.blocks[0]);
  }
  finish();
}
(async()=>{
  await test();
  await conflict();
  if (process.argv[2]) await built(process.argv[2]);
  console.log('Verified text navigation, correction validation, multi-volume JSON, checkout conflicts and publication confirmation.');
})().catch(e => {console.error(e);process.exitCode=1;});
