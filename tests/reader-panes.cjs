// Exercise the reader's pane controls without requiring a browser or private scans.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
require('../reader/render.js');
require('../reader/volume.js');
const app=fs.readFileSync(require.resolve('../reader/app.js'),'utf8');
const controls=app.slice(app.indexOf('const orderKey='),app.indexOf('function showMode('));
const storage=new Map();
const localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
function setup(store=localStorage) {
  const node=id=>({id,scrollTo(){},querySelector(){return {insertAdjacentHTML(){}}}});
  const ids=['latin','divider','fac','translation','reading','canvas','englishScroll','panes'];
  const nodes=Object.fromEntries(ids.map(k=>[k,node(k)]));
  const host=nodes.panes;
  host.children=ids.slice(0,4).map(k=>nodes[k]);
  host.classList={toggle(){}};
  host.insertBefore=(element,next)=>{
    host.children.splice(host.children.indexOf(element),1);
    host.children.splice(host.children.indexOf(next),0,element);
  };
  const ctx={localStorage:store,mode:'tfe',paneIds:{t:'latin',e:'translation',f:'fac'},
    paneNames:{t:'Latin',e:'English',f:'Facsimile'},$:id=>nodes[id],one:()=>null,all:()=>[],
    esc:CalovRender.esc,getComputedStyle:()=>({flexDirection:'row'}),shown:()=>false,toast(){}};
  vm.runInNewContext(controls,ctx);
  ctx.order=mode=>{
    ctx.mode=mode;
    ctx.arrangePanes();
    assert.equal(host.children[1].id,'divider');
    return host.children.slice(0,mode.length+1).map(e=>e.id).join(' ');
  };
  ctx.move=(pane,step)=>ctx.movePane({dataset:{pane,step},closest:()=>false});
  return ctx;
}
const first=setup();
assert.equal(first.order('tfe'),'latin divider translation fac');
first.move('f',-1);
first.move('f',-1);
assert.equal(first.order('tfe'),'fac divider latin translation');
assert.equal(first.order('te'),'latin divider translation');
first.move('t',1);
assert.equal(first.order('te'),'translation divider latin');
assert.equal(first.order('tfe'),'fac divider translation latin');
assert.equal(setup().order('tfe'),'fac divider translation latin');
assert.ok(first.orderButtons('e',1,['f','e','t'],true).includes('Move English up'));
first.saveOrder('');
assert.equal(setup().order('te'),'latin divider translation');
const limited=setup({getItem(){throw Error()},setItem(){throw Error()}});
limited.order('te');
limited.move('t',1);
assert.equal(limited.order('te'),'translation divider latin');
for(const [opening,scan,provider] of [[50,49,'Göttingen'],[15,13,'Example']]){
  let html;
  const page={seq:opening,scan},input={value:'',focus(){}};
  global.document={getElementById:()=>({...input,replaceChildren(){},insertAdjacentHTML(){}})};
  CalovVolume.chooser({pages:[page],opening,provider},(_,body)=>{html=body},()=>{},page);
  assert.ok(html.includes('“scan '+scan+'” for '+provider+' or “leaf '+opening+'”'));
}
console.log('Verified pane order, storage fallback, vertical controls and volume-specific scan guidance.');
