/* NODE_PATH=/path/to/node_modules node tests/team-ui.cjs
   Offline dashboard tests. Every request must match the next expected action. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM, VirtualConsole} = require('jsdom');
const read = file => fs.readFileSync(path.join(__dirname,'../editor/team',file),'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));
const admin = 'admin@example.org', email = 'editor@example.org';
const site = 'https://calov.editions.wls.edu';
const policyURL = 'https://dash.cloudflare.com/' + 'a'.repeat(32) +
  '/one/access-controls/policies/aaaa1111-abcd-abcd-abcd-123456789abc/edit';
const team = {email:admin,version:'t0',members:[],submissions:[],policyURL};
const reference = {email,version:'draft-1',base:'reader-1'};
const submission = {...reference,submitted:'2026-12-22T12:00:00Z',pending:false};
const ticket = { ...team, submissions:[submission], members:[{email,role:'editor'}] };
const draft = {pending:false,stale:false,active:true,changes:[
  {volume:1,leaf:71,passage:'cal-v1-a',latin:['Verbum','Verbum'],
    english:['The Word.','The <img src=x onerror="bad()"> Word.']},
  {volume:2,leaf:39,passage:'cal-v2-b',latin:['a𝔄b','a𝔅b'],english:['God','God alone']}
]};

async function setup(initial = team, code = 200) {
  const errors = [], calls = [], questions = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError',error=>errors.push(error));
  const w = new JSDOM(read('index.html'),{
    url:site+'/editor/team/',runScripts:'outside-only',virtualConsole:vc
  }).window;
  const $ = id => w.document.getElementById(id);
  const one = selector => w.document.querySelector(selector);
  assert.equal(one('script:not([src]),style,[style],[onclick]'),null);
  assert.ok(one('a[href="/cdn-cgi/access/logout"]'));
  w.HTMLDialogElement.prototype.showModal = function(){this.open=true};
  w.HTMLDialogElement.prototype.close = function(){this.open=false};
  const expect = (route,body,result,status=200) => calls.push({route,body,result,status});
  const answer = (pattern,yes) => questions.push({pattern,yes});
  w.confirm = text => {
    const next = questions.shift();
    if(!next || !next.pattern.test(text)){
      errors.push(Error('Unexpected confirmation: '+text));
      return false;
    }
    return next.yes;
  };
  w.fetch = async (url,init) => {
    try {
      const next = calls.shift();
      assert.ok(next,'Unexpected request '+url);
      assert.equal(url,'/editor/'+next.route);
      assert.equal(init.credentials,'same-origin');
      assert.equal(init.redirect,'error');
      assert.equal(init.cache,'no-store');
      if(next.body){
        assert.equal(init.method,'POST');
        assert.equal(init.headers['Content-Type'],'application/json');
        assert.equal(init.headers['X-Calov-Editor'],'1');
        assert.equal(init.headers['X-Calov-Account'],admin);
        assert.deepEqual(JSON.parse(init.body),next.body);
      } else {
        assert.equal(init.method||'GET','GET');
        assert.equal(init.body,undefined);
      }
      return Response.json(await next.result,{status:next.status});
    } catch(error) {
      errors.push(error);
      throw error;
    }
  };
  function checked(){
    assert.deepEqual(errors,[]);
    assert.deepEqual(calls,[]);
    assert.deepEqual(questions,[]);
  }
  function choose(select,value){
    select.value=value;
    select.dispatchEvent(new w.Event('change',{bubbles:true}));
  }
  async function click(target){
    (typeof target==='string'?$(target):target).click();
    await settle();
    checked();
  }
  async function inspect(result,status=200){
    expect('review',{...reference,action:'inspect'},result,status);
    await click(one('#queueList button'));
    assert.ok($('review').open);
    assert.equal($('submittedBy').textContent,email);
    assert.ok(!$('approved').checked && $('publish').disabled);
  }
  expect('team',null,initial,code);
  w.eval(read('app.js'));
  await settle();
  checked();
  return {w,$,one,expect,answer,choose,click,inspect,finish(){w.close();checked()}};
}

async function access() {
  const { $,one,expect,answer,choose,click,finish } = await setup({},403);
  assert.ok($('workspace').hidden);
  assert.match($('feedback').textContent,/administrator access/i);
  expect('team',null,team);
  await click('refresh');
  assert.ok(!$('workspace').hidden);
  assert.ok($('account').textContent.includes(admin));
  assert.equal($('policy').href,policyURL);
  assert.equal(one('#people select, #people button'),null);
  assert.equal($('role').value,'editor');
  assert.equal($('count').textContent,'0');
  const add = one('#add button');
  $('email').value=admin.toUpperCase();
  await click(add);
  assert.match($('feedback').textContent,/already/);
  $('email').value=email.toUpperCase();
  const added = {...ticket,version:'t1',submissions:[]};
  expect('team',{action:'grant',email,role:'editor',version:'t0'},added);
  await click(add);
  assert.equal($('email').value,'');
  assert.equal(one('#people select').getAttribute('aria-label'),'Role for '+email);
  assert.equal(one('#people select').value,'editor');
  $('email').value=email;
  await click(add);
  assert.match($('feedback').textContent,/already/);
  answer(/Change .* to publisher/,false);
  choose(one('#people select'),'publisher');
  assert.equal(one('#people select').value,'editor');
  answer(/Change .* to publisher/,true);
  const promoted = {...added,version:'t2',members:[{email,role:'publisher'}]};
  expect('team',{action:'grant',email,role:'publisher',version:'t1'},promoted);
  choose(one('#people select'),'publisher');
  await settle();
  assert.equal(one('#people select').value,'publisher');
  answer(/Remove .* from Calov/,false);
  await click(one('#people button'));
  answer(/Remove .* from Calov/,true);
  expect('team',{action:'remove',email,version:'t2'},{error:'Team changed. Refresh.'},409);
  await click(one('#people button'));
  assert.equal(one('#people select').value,'publisher');
  assert.match($('feedback').textContent,/Team changed/);
  expect('team',null,{...promoted,version:'t3'});
  await click('refresh');
  answer(/Remove .* from Calov/,true);
  expect('team',{action:'remove',email,version:'t3'},{...team,version:'t4'});
  await click(one('#people button'));
  assert.equal(one('#people select'),null);
  $('email').value=email;
  choose($('role'),'publisher');
  assert.match($('details').textContent,/publish/i);
  answer(/publish directly/,false);
  await click(add);
  answer(/publish directly/,true);
  expect('team',{action:'grant',email,role:'publisher',version:'t4'},promoted);
  await click(add);
  assert.equal(one('#people select').value,'publisher');
  assert.equal($('role').value,'editor');
  finish();
}

async function review() {
  const {w,$,one,expect,click,inspect,finish} = await setup(ticket);
  await inspect(draft);
  assert.ok(!$('approve').hidden && !$('publish').hidden && !$('sendBack').hidden);
  const links = $('changes').querySelectorAll('a');
  assert.deepEqual([...links].map(l=>l.href),[site+'/#cal-v1-a',site+'/v02/#cal-v2-b']);
  assert.ok([...links].every(l=>l.rel.includes('noopener')));
  assert.equal(one('#changes img, #changes script'),null);
  const words = [...$('changes').querySelectorAll('p')];
  assert.deepEqual(words.map(p=>p.lang),['en','en','la','la','en','en']);
  assert.deepEqual(words.map(p=>p.textContent),[
    ...draft.changes[0].english,...draft.changes[1].latin,...draft.changes[1].english
  ]);
  assert.equal(words[2].querySelector('mark').textContent,'𝔄');
  assert.equal(words[3].querySelector('mark').textContent,'𝔅');
  await click('publish'); // No approval, no request.
  await click('approved');
  assert.ok(!$('publish').disabled);
  await click('close');
  assert.ok(!$('review').open);
  await inspect(draft); // Approval is never reused.
  await click('approved');
  let resolve;
  expect('review',{...reference,action:'publish'},new Promise(r=>{resolve=r}));
  $('publish').click();
  assert.ok($('publish').disabled && $('close').disabled && $('refresh').disabled);
  const cancel = new w.Event('cancel',{cancelable:true});
  $('review').dispatchEvent(cancel);
  assert.ok(cancel.defaultPrevented);
  $('publish').click();
  expect('team',null,team);
  resolve({version:'reader-2'});
  await settle();
  assert.ok(!$('review').open && !$('refresh').disabled);
  assert.equal($('count').textContent,'0');
  assert.match($('feedback').textContent,/Published/);
  finish();
}

async function conflicts() {
  const { $,one,expect,answer,click,inspect,finish } = await setup(ticket);
  await inspect({...draft,changes:[]});
  assert.ok($('approve').hidden);
  await click('close');
  await inspect({...draft,active:false});
  assert.ok($('publish').hidden && $('confirm').hidden && !$('sendBack').hidden);
  await click('close');
  await inspect(draft);
  await click('approved');
  expect('review',{...reference,action:'publish'},{error:'The draft changed. <b>Refresh.</b>'},409);
  await click('publish');
  assert.ok($('review').open && $('approve').hidden);
  assert.equal(one('#notice b'),null);
  assert.match($('notice').textContent,/draft changed/);
  await click('close');
  await inspect({...draft,stale:true});
  assert.ok($('publish').hidden && $('confirm').hidden && !$('sendBack').hidden);
  assert.match($('notice').textContent,/reader changed/);
  answer(/Return .* for revision/,false);
  await click('sendBack');
  assert.ok($('review').open);
  answer(/Return .* for revision/,true);
  expect('review',{...reference,action:'return'},{returned:true});
  expect('team',null,team);
  await click('sendBack');
  assert.ok(!$('review').open);
  assert.match($('feedback').textContent,/returned/);
  finish();
}

async function recovery() {
  const interrupted = {...ticket,submissions:[{...submission,pending:true}],members:[]};
  const { $,one,expect,click,inspect,finish } = await setup(interrupted);
  assert.match(one('#queueList button').textContent,/publication/i);
  await inspect({...draft,active:false,stale:true,pending:true});
  assert.ok($('publish').hidden && $('sendBack').hidden && $('confirm').hidden);
  assert.match($('notice').textContent,/reconcile the source/);
  await click('close');
  await inspect({...draft,active:false,pending:true});
  assert.ok(!$('publish').hidden && $('sendBack').hidden);
  assert.match($('publish').textContent,/Resume/);
  await click('approved');
  expect('review',{...reference,action:'publish'},{version:'reader-2'});
  expect('team',null,team);
  await click('publish');
  assert.ok(!$('review').open);
  finish();
}

access().then(review).then(conflicts).then(recovery).then(()=>{
  console.log('Team roles, access conflicts, safe comparison, review, return, approval and publication recovery passed.');
}).catch(error=>{console.error(error);process.exitCode=1});
