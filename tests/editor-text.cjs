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
  const api = Object.assign(state,{
    live:state.live||edition('reader1'),posts:[],saves:[],submissions:[],history:[]
  });
  function latest() {
    return {version:'',base:api.live.version,source:api.live.source,saved:'',
      ready:!api.disconnected,pending:false,email:api.email||'editor@example.org',role:api.role||'admin',
      submitted:'',...api.draft};
  }
  w.fetch = async (url, init) => {
    assert.equal(init.credentials, 'same-origin');
    assert.equal(init.cache, 'no-store');
    assert.equal(init.mode, 'same-origin');
    assert.equal(init.redirect, 'error');
    if (init.body) {
      assert.equal(init.method,'POST');
      assert.equal(init.headers['Content-Type'],'application/json');
      assert.equal(init.headers['X-Calov-Editor'],'1');
      const update = JSON.parse(init.body);
      assert.equal(init.headers['X-Calov-Account'],latest().email);
      assert.ok(url === '/editor/publish' || url === '/editor/draft' || url === '/editor/submit');
      const publishing = url === '/editor/publish';
      const submitting = url === '/editor/submit';
      assert.deepEqual(Object.keys(update).sort(),publishing || submitting ? ['base','version'] : ['base','source','version']);
      (publishing ? api.posts : submitting ? api.submissions : api.saves).push(update);
      if (api.saveWait && !publishing) await api.saveWait;
      if (update.version !== latest().version || update.base !== (latest().pending ? latest().base : api.live.version))
        return Response.json({error:'Version changed.'},{status:409});
      if (submitting) {
        assert.equal(api.role,'editor');
        assert.ok(api.draft && !api.draft.submitted);
        api.draft.submitted = '2026-12-20T10:01:00Z';
        return Response.json(latest());
      }
      if (!publishing) {
        if (api.blockSave) return Response.json({error:'Draft save failed.'},{status:503});
        api.draft = JSON.stringify(api.live.source) === JSON.stringify(update.source) ? null :
          {version:'draft'+api.saves.length,base:api.live.version,baseSource:api.live.source,
           source:update.source, saved:'2026-12-20T10:00:00Z'};
        return Response.json(latest());
      }
      assert.ok(api.draft);
      if (api.partial) {
        api.draft.pending = true;
        return Response.json({error:'Retry publication.'},{status:503});
      }
      api.live = {source:api.draft.source,version:'reader2'};
      api.draft = null;
      return Response.json(api.live);
    }
    if (url === '/edition.json') return Response.json(api.live);
    if (url === '/editor/catalog.json') return Response.json(api.catalog || catalog);
    if (url === '/editor/draft') return Response.json(latest());
    if (url.startsWith('/editor/audit')) {
      api.history.push(url);
      if (api.auditOffline) return Response.json({error:'Check connection.'},{status:503});
      const first = url === '/editor/audit';
      if (api.emptyHistory || (first && api.sparseHistory))
        return Response.json({items:[],cursor:api.emptyHistory ? '' : 'older'});
      return Response.json({items:[{time:'2026-12-20T10:00:00Z',
        action:first?'Published':'Saved draft',actor:'<i>editor</i>@example.org',
        passages:[first?'cal-v1-a':'cal-v2-a','<svg>'],owner:'author@example.org',draft:first?'uuid-1':'uuid-2',
        commit:first ? 'abcde'.repeat(8) : 'not-a-sha'}],cursor:first?'a/?x=&':''});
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
  assert.equal($('team').hidden,false);
  assert.equal($('submit').hidden,true);
  assert.equal($('publish').hidden,false);
  assert.match($('account').textContent,/Administrator/);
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
  assert.equal($('publish').disabled,true);
  assert.equal(api.saves.length,0);
  const dirty = new w.Event('beforeunload',{cancelable:true});
  w.dispatchEvent(dirty);
  assert.ok(dirty.defaultPrevented);
  await click('save');
  assert.equal($('review').open,false,$('problem').textContent);
  assert.deepEqual(api.saves,[{version:'',base:'reader1',source:{format:1,changes:[edited]}}]);
  assert.deepEqual(api.posts,[]);
  assert.equal(api.live.source.changes.length,0);
  assert.ok($('save').disabled);
  assert.ok(!$('publish').disabled);
  assert.equal($('list').children.length,1);
  const clean = new w.Event('beforeunload',{cancelable:true});
  w.dispatchEvent(clean);
  assert.equal(clean.defaultPrevented,false);
  // Closing the tab and returning restores the draft, even when visiting another volume.
  const resumed = await setup('?volume=1&passage=cal-v1-a',{draft:api.draft});
  resumed.$('list').firstChild.click();
  await settle();
  assert.equal(resumed.$('english').value,proposed);
  assert.match(resumed.$('source').textContent,/saved privately/);
  assert.equal(resumed.$('publish').disabled,false);
  await resumed.click('revert');
  await resumed.click('save');
  assert.equal(resumed.api.draft,null);
  assert.equal(resumed.$('publish').disabled,true);
  assert.match(resumed.$('notice').textContent,/cleared/);
  resumed.finish();
  set('english','Another local edit.');
  await click('publish');
  assert.equal($('review').open,false);
  await click('reset');
  assert.equal($('english').value,proposed);
  await click('publish');
  assert.equal($('review').open,true,$('problem').textContent);
  assert.equal($('comparison').children.length,1);
  assert.match($('confirm').textContent,/public/);
  assert.equal($('send').disabled,true);
  await click('send');
  assert.deepEqual(api.posts,[]);
  await click('agree');
  api.draft.version='draft2';
  api.draft.source.changes.push(other);
  await click('send');
  assert.match($('result').textContent,/Version changed/);
  assert.equal(api.live.version,'reader1');
  await click('close');
  await click('publish');
  assert.equal($('comparison').children.length,2);
  await click('agree');
  await click('send');
  assert.equal(api.live.version,'reader2');
  assert.equal($('review').open,false);
  assert.deepEqual(api.posts,[{version:'draft1',base:'reader1'},{version:'draft2',base:'reader1'}]);
  assert.equal($('publish').disabled,true);
  assert.equal($('list').children.length,0);
  assert.equal($('readings').children.length,2);
  assert.match($('notice').textContent,/Published/);
  await click('revert');
  assert.equal($('english').value,english);
  await click('save');
  assert.deepEqual(api.draft.source.changes,[other]);
  assert.ok(!$('publish').disabled);
  await click('restore');
  assert.equal($('english').value,proposed);
  await click('save');
  assert.equal(api.draft,null);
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
  const {api,$,click,set,finish} = await setup('#cal-v2-a',{disconnected:true,live:edition('old',other)});
  assert.match($('state').textContent,/unavailable/);
  set('english',proposed);
  await click('save');
  assert.ok($('publish').disabled);
  assert.deepEqual(api.draft.source.changes,[other,edited]);
  api.disconnected = false;
  await click('refresh');
  assert.ok(!$('publish').disabled);
  set('english','The Word existed.');
  api.draft.version='draft2';
  api.draft.source.changes[1].english='The Word was.';
  await click('save');
  assert.equal($('review').open,false);
  assert.equal($('conflict').hidden,false);
  assert.equal($('english').value,'The Word existed.');
  assert.equal($('publish').disabled,true);
  await click('keep');
  await click('save');
  assert.equal(api.draft.source.changes[1].english,'The Word existed.');
  assert.equal($('conflict').hidden,true);
  set('english',proposed);
  api.draft=null;
  await click('refresh');
  assert.equal($('conflict').hidden,false);
  await click('take');
  assert.equal($('english').value,english);
  assert.deepEqual(api.posts,[]);
  finish();
}
async function stale() {
  const old = edition('old');
  const draft = {version:'stale',source:edition('',edited).source,base:old.version,
    baseSource:old.source,saved:'2026-12-18T10:00:00Z'};
  const site = await setup('#cal-v2-a',{live:edition('current',other),draft});
  assert.equal(site.$('publish').disabled,true);
  assert.equal(site.$('english').value,proposed);
  assert.ok(site.$('conflict').hidden);
  assert.match(site.$('state').textContent,/reader changed/);
  await site.click('save');
  assert.deepEqual(site.api.draft.source.changes,[other,edited]);
  assert.equal(site.$('publish').disabled,false);
  site.finish();
  const changed = {...edited,english:'This is another reading.'};
  const competing = await setup('#cal-v2-a',{live:edition('new',changed,other),draft});
  assert.equal(competing.$('conflict').hidden,false);
  await competing.click('save');
  assert.equal(competing.api.saves.length,0);
  await competing.click('take');
  await competing.click('refresh');
  assert.equal(competing.$('english').value,changed.english);
  await competing.click('save');
  assert.equal(competing.api.draft,null);
  assert.equal(competing.$('publish').disabled,true);
  competing.finish();
}
async function failures() {
  const {api,$,click,set,finish} = await setup('#cal-v2-a',{blockSave:true});
  set('english',proposed);
  await click('save');
  assert.equal($('english').value,proposed);
  assert.equal($('publish').disabled,true);
  assert.match($('problem').textContent,/save failed/);
  api.blockSave = false;
  let resume;
  api.saveWait = new Promise(resolve => {resume=resolve;});
  await click('save');
  assert.ok($('english').readOnly && $('save').disabled && $('publish').disabled);
  resume();
  await settle();
  assert.equal($('english').readOnly,false);
  assert.equal($('publish').disabled,false);
  api.partial = true;
  await click('publish');
  await click('agree');
  await click('send');
  assert.equal($('confirm').hidden,true);
  assert.match($('result').textContent,/Retry/);
  await click('close');
  assert.equal($('english').readOnly,true);
  assert.equal($('save').disabled,true);
  assert.equal($('publish').disabled,false);
  assert.match($('state').textContent,/unfinished/);
  api.partial = false;
  await click('publish');
  assert.match($('title').textContent,/Resume/);
  await click('agree');
  await click('send');
  assert.equal($('review').open,false);
  assert.deepEqual(api.live.source.changes,[edited]);
  assert.equal($('english').readOnly,false);
  finish();
  // The swap succeeded but updating private history still needs a retry.
  const retry = await setup('#cal-v2-a',{live:edition('new',edited),
    draft:{version:'draft2',base:'old',baseSource:edition('old').source,
      source:edition('new',edited).source,pending:true,saved:'2026-12-19T19:00:00Z'}});
  await retry.click('publish');
  assert.equal(retry.$('comparison').children.length,1);
  await retry.click('agree');
  await retry.click('send');
  assert.deepEqual(retry.api.posts,[{base:'old',version:'draft2'}]);
  assert.equal(retry.$('english').readOnly,false);
  retry.finish();
}
async function submission() {
  const {api,$,click,set,finish} = await setup('#cal-v2-a',{role:'editor',disconnected:true});
  assert.equal($('team').hidden,true);
  assert.equal($('publish').hidden,true);
  assert.equal($('submit').hidden,false);
  assert.match($('account').textContent,/Editor · editor@example.org/);
  assert.equal($('submit').disabled,true);
  set('english',proposed);
  assert.equal($('submit').disabled,true);
  await click('save');
  assert.equal($('submit').disabled,false);
  assert.equal($('publish').disabled,true);
  await click('submit');
  assert.equal($('review').open,true,$('problem').textContent);
  assert.equal($('comparison').children.length,1);
  assert.match($('agreement').textContent,/submit/);
  assert.equal($('send').disabled,true);
  await click('agree');
  api.draft.version = 'draft-other-tab';
  await click('send');
  assert.match($('result').textContent,/Version changed/);
  await click('close');
  await click('submit');
  await click('agree');
  await click('send');
  assert.equal($('review').open,false);
  assert.deepEqual(api.submissions,[{version:'draft1',base:'reader1'},{version:'draft-other-tab',base:'reader1'}]);
  assert.equal(api.posts.length,0);
  assert.equal(api.live.source.changes.length,0);
  await click('refresh');
  assert.match($('source').textContent,/Submitted for review/);
  assert.equal($('submit').disabled,true);
  set('english','And the Word was there.');
  assert.match($('state').textContent,/withdraw/);
  await click('save');
  assert.ok(!api.draft.submitted);
  assert.equal($('submit').disabled,false);
  api.live = edition('new',other);
  await click('refresh');
  assert.equal($('submit').disabled,true);
  assert.match($('state').textContent,/reader changed/);
  await click('save');
  assert.equal($('submit').disabled,false);
  await click('submit');
  assert.equal($('comparison').children.length,1);
  await click('close');
  api.email = 'other@example.org';
  await click('refresh');
  assert.match($('problem').textContent,/account changed/);
  finish();
  const publisher = await setup('#cal-v2-a',{role:'publisher',draft:api.draft,live:api.live});
  assert.equal(publisher.$('team').hidden,true);
  assert.equal(publisher.$('submit').hidden,true);
  assert.equal(publisher.$('publish').disabled,false);
  await publisher.click('publish');
  await publisher.click('agree');
  await publisher.click('send');
  assert.equal(publisher.api.posts.length,1);
  assert.equal(publisher.api.submissions.length,0);
  publisher.finish();
}
async function history() {
  const {api,$,click,set,finish} = await setup('?view=history');
  assert.equal($('audit').open,true);
  assert.equal($('events').children.length,1);
  assert.equal($('events').querySelector('i,svg'),null);
  assert.match($('events').textContent,/Published/);
  assert.match($('events').textContent,/Editor · author@example.org/);
  assert.match($('events').textContent,/Correction reference · uuid-1/);
  assert.equal($('events').querySelector('a').href,'https://github.com/wlslibrary/calov/commit/'+'abcde'.repeat(8));
  for (const search of [' EdiToR ','AUTHOR@','v1-A','UID-1']) {
    set('historyFilter',search);
    assert.equal($('events').firstChild.hidden,false);
  }
  set('historyFilter','V2-a');
  assert.equal($('events').firstChild.hidden,true);
  assert.match($('historyMatches').textContent,/No matches.*older/);
  assert.equal($('more').hidden,false);
  assert.equal(api.history.length,1);
  await click('more');
  assert.equal(api.history.at(-1),'/editor/audit?cursor=a%2F%3Fx%3D%26');
  assert.equal($('events').children.length,2);
  assert.equal($('events').querySelectorAll('a').length,1);
  assert.equal($('more').hidden,true);
  assert.equal($('events').firstChild.hidden,true);
  assert.equal($('events').lastChild.hidden,false);
  assert.match($('historyMatches').textContent,/1 of 2/);
  set('historyFilter','unrelated');
  assert.match($('historyMatches').textContent,/No matches/);
  assert.doesNotMatch($('historyMatches').textContent,/older/);
  set('historyFilter','');
  assert.equal($('events').querySelectorAll('li[hidden]').length,0);
  $('events').querySelector('button').click();
  await settle();
  assert.equal($('audit').open,false);
  assert.equal($('identifier').textContent,'cal-v1-a');
  api.auditOffline=true;
  await click('history');
  assert.match($('auditState').textContent,/connection/);
  api.auditOffline=false;
  await click('more');
  assert.equal($('events').children.length,1);
  await click('dismiss');
  api.sparseHistory=true;
  await click('history');
  assert.equal($('events').children.length,0);
  assert.match($('historyMatches').textContent,/older/);
  assert.equal($('more').hidden,false);
  set('historyFilter','uid-2');
  await click('more');
  assert.equal($('events').firstChild.hidden,false);
  assert.equal($('more').hidden,true);
  await click('dismiss');
  api.emptyHistory=true;
  await click('history');
  assert.equal($('historyFilter').value,'');
  assert.equal($('more').hidden,true);
  assert.match($('historyMatches').textContent,/No activity to show/);
  await click('dismiss');
  finish();
}
async function built(root) {
  const json = file => JSON.parse(fs.readFileSync(path.join(root,file),'utf8'));
  const release = json('internal/catalog.json');
  const part = url => {
    const v = release.find(v=>url.startsWith(v.base));
    return json('v'+String(v.volume).padStart(2,'0')+'/site/'+url.slice(url.indexOf('data/')));
  };
  const {api,$,set,click,finish} = await setup('?volume=2&passage=cal-v2-x0535-04',{catalog:release,part});
  assert.equal($('leaf').value,'535');
  assert.match($('latin').value,/scientia media/);
  set('english',$('english').value.replace('Is there','Is there truly'));
  await click('save');
  assert.equal(api.draft.source.changes[0].passage,'cal-v2-x0535-04');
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
  await stale();
  await failures();
  await submission();
  await history();
  if (process.argv[2]) await built(process.argv[2]);
  console.log('Verified navigation, correction validation, drafts, conflict recovery, editor submission, publisher controls, resume and private history.');
})().catch(e => {console.error(e);process.exitCode=1;});
