(() => {
'use strict';
const $ = id => document.getElementById(id);
const one = s => document.querySelector(s);
const all = s => Array.from(document.querySelectorAll(s));
const {esc,reviewLabel}=CalovRender;
const data = JSON.parse($('records').textContent);
const images = JSON.parse($('pictures').textContent);
const {work:w,passages,authorities} = data;
const pages = w.pages;
const english = w.english;
const translations = new Map(w.translations.map(t=>[t.ids[0],t]));
const draft = t => t?.status==='accepted'?'editor reviewed':'AI draft, pending editorial review';
let focusLang='la', hitLang='la', lastMode='tf';
const defaultMode = () => phone()?'t':(english?'te':(hasScans?'tf':'t'));
const run = data.annotationRun;
const countBy = key => passages.reduce((count,b)=>count+(b[key]?.length||0),0);
const provider = esc(w.provider);
const notice = images[w.sourceNotice.sequence];
const fileBase = w.slug+'-v'+w.volume;
const hasScans = !!images[w.opening];
const bySeq = seq => pages.find(p=>p.seq===Number(seq));
const byId = id => passages.find(b=>b.id===id);
const onPage = p => passages.filter(b=>b.seq===p.seq);
const folio = p => p.printed ? 'Page '+p.printed : 'Scan '+p.scan;
const pageOf = id => bySeq(byId(id)?.seq) || pages.find(p=>p.id===id);
const phone = () => matchMedia('(max-width:670px)').matches;
const small = () => matchMedia('(max-width:1050px)').matches;
const shown = key => !$({t:'latin',f:'fac',e:'translation'}[key]).hidden;
let page=bySeq(w.opening), imagePage=page, selected, pinned=false, mode='', ratio=52, zoom=100;
let lined=false, notes=false, links=true, prefixes=false, italic=false, size=20, leading=1.64;
let results=null, returnAction=null, timer, found=null, hitOffset=0;
const iconPaths = {
  search:'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
  index:'M5 3h13a1 1 0 0 1 1 1v17H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M4 18h15M8 3v15M19 7h2m-2 4h2',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 11v6m0-10v.3',
  quote:'M4 16c-1-6 0-9 5-11L6 11h4v7H4zM14 16c-1-6 0-9 5-11l-3 6h4v7h-6z',
  side:'M3 4h18v16H3zM9 4v16M5 8h1m-1 4h1', down:'M6 9l6 6 6-6',
  left:'M15 5l-7 7 7 7', right:'M9 5l7 7-7 7',
  layout:'M3 4h18v16H3zM12 4v16', text:'M4 7V4h16v3M12 4v16m-4 0h8',
  image:'M3 4h18v16H3zM4 18l5-5 3 3 4-5 5 6M8 9h.5',
  link:'M10 14l4-4m-5-1-3 3a4 4 0 0 0 6 6l3-3M9 9l3-3a4 4 0 0 1 6 6l-3 3',
  open:'M14 4h6v6m0-6-9 9m-1-8H4v15h15v-6',
  lines:'M4 6h16M4 12h11M4 18h14',
  plus:'M5 12h14m-7-7v14', minus:'M5 12h14', fit:'M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5M9 9h6v6H9z',
  large:'M4 9V4h5M4 4l6 6m10 5v5h-5m5 0-6-6M4 15v5h5M4 20l6-6m10-5V4h-5m5 0-6 6',
  close:'M5 5l14 14M5 19 19 5'
};
all('[data-icon]').forEach(e=>{
  const d=iconPaths[e.dataset.icon];
  e.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>');
  if(e.tagName==='BUTTON'){
    if(!e.ariaLabel) e.setAttribute('aria-label',e.textContent.trim());
    if(!e.title) e.title=e.getAttribute('aria-label');
  }
});
function toast(text) {
  $('toast').textContent=text; clearTimeout(timer);
  timer=setTimeout(()=>$('toast').textContent='',3100);
}
function dialog(title,html) {
  $("panel").onchange=null; $("dialogTitle").textContent=title; $('panel').innerHTML=html;
  if(!$('modal').open) $('modal').showModal();
  $('modal').scrollTop=0;
}
const close=()=> $('modal').close();
$('close').onclick=close;
$('modal').addEventListener('click',e=>{
  if(e.target!==$('modal')) return;
  const r=$('modal').getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) close();
});
function contents(open) {
  $('app').classList.toggle('closed',!open);
  $('expand').setAttribute('aria-expanded',String(open));
  one('main').inert=small()&&open;
  if(small()&&open) $('collapse').focus();
}
$('collapse').onclick=$('shade').onclick=()=>{contents(false);$('expand').focus()};
$('expand').onclick=()=>contents(true);
let group='';
for(const p of pages){
  if(group!==p.group){
    group=p.group;
    $('toc').insertAdjacentHTML('beforeend','<h3>'+esc(group)+'</h3>');
  }
  const a=document.createElement('a');
  a.href='#'+p.id; a.dataset.page=p.seq;
  a.innerHTML='<span>'+esc(p.label)+'</span><span>'+esc(p.printed||'')+'</span>';
  a.onclick=e=>{e.preventDefault();go(p)};
  $('toc').append(a);
}
function listPages(){
  dialog('Go to a page','<p class="weak">Selected pages in reading order. Printed numbers differ from '+provider+'’s scan sequence.</p>'+
    pages.map(p=>'<button class="row" data-jump="'+p.seq+'"><span>'+esc(p.label)+'</span><small>'+esc((p.printed?'p. '+p.printed+' · ':'')+'Scan '+p.scan)+'</small></button>').join(''));
  all('[data-jump]').forEach(e=>e.onclick=()=>go(bySeq(e.dataset.jump)));
}
$('jump').onclick=listPages;
$('volumes').onclick=()=>{
  dialog('Volumes in this edition','<p>'+esc(w.coverage)+'</p><button class="row" id="select-volume"><span>'+esc(w.volumeLabel)+' · '+esc(w.year)+'</span>Browse pages →</button><p class="weak">Search covers only this selection.</p>');
  $('select-volume').onclick=listPages;
};
function showMode(m){
  if(!w.translations.length) m=m.replace('e','');
  if(!hasScans&&m==='tf') m='t';
  mode=m||'t';
  for (const [k,v] of Object.entries({t:'latin',f:'fac',e:'translation'})) $(v).hidden=!mode.includes(k);
  $('panes').className=mode.length===3?'triple':(mode==='tf'||mode==='te'?'split':'');
  if(mode!=='f')lastMode=mode;
  if(!shown('e'))focusLang='la';
  if(!shown('t')&&shown('e'))focusLang='en';
  $('englishSwitch').setAttribute('aria-pressed',String(shown('e')));
  $('englishSwitch').title=shown('e')?'Hide English':'Show English';
  if(mode==='tfe'&&!small()&&innerWidth<1390)contents(false);
  if(selected){
    updateCitation();
    for(const lang of ['la','en'])if(shown(lang==='en'?'e':'t'))reveal(selected,lang);
  }
  if(shown('f')) scale(zoom,false);
  $('reading').tabIndex=shown('t')?0:-1;
  $('sync').textContent=pinned?'Image pinned':(hasScans&&shown('f')?'Linked to scan '+page.scan:w.provider+' scan '+page.scan);
}
function chooseMode(){
  const choices=[['t','Transcription'],['f',hasScans?'Facsimile':w.provider+' link']];
  if(hasScans)choices.push(['tf','Latin and facsimile']);
  if(english){
    choices.push(['e','English only'],['te',w.languageName+' and English']);
    if(hasScans)choices.push(['fe','Facsimile and English'],['tfe','All three']);
  }
  dialog('Reading panes','<div class="options">'+choices.filter(a=>hasScans||a[0]!=='tf').map(([k,l])=>
    '<button data-mode="'+k+'" aria-pressed="'+(k===mode)+'">'+l+'</button>').join('')+'</div>'+
    (english?'<p class="weak">English '+esc(english.version)+' · '+(english.accepted===english.total?'Editor reviewed':'AI translation for editorial review')+'</p>':'<p class="weak">No English passages are available in this build.</p>')+
    '<div class="options"><button id="resetView">Reset layout</button></div>');
  all('[data-mode]').forEach(e=>e.onclick=()=>{showMode(e.dataset.mode);close()});
  $('resetView').onclick=()=>{resize(52);pinned=false;showMode(defaultMode());setImage(page);scale(100);close()};
}
$('layout').onclick=chooseMode;
$('englishSwitch').hidden=!english;
$('englishSwitch').onclick=()=>showMode(shown('e')?(mode.replace('e','')||'t'):(phone()?'e':mode+'e'));

function resize(r) {
  ratio=Math.round(Math.min(70,Math.max(30,r)));
  $('panes').style.setProperty('--ratio',ratio);
  $('divider').setAttribute('aria-valuenow',ratio);
  scale(zoom,false);
}
$('divider').onpointerdown=e=>$('divider').setPointerCapture(e.pointerId);
$('divider').onpointermove=e=>{
  if(!$('divider').hasPointerCapture(e.pointerId))return;
  const bounds=$('panes').getBoundingClientRect();
  resize(100*(e.clientX-bounds.left)/bounds.width);
};
$('divider').onkeydown=e=>{
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();resize(ratio+(e.key==='ArrowLeft'?-4:4))}
};
function scale(value,center=true){
  const c=$('canvas'),s=$('sheet');
  if(!c.clientWidth)return;
  const x=(c.scrollLeft+c.clientWidth/2)/c.scrollWidth,y=(c.scrollTop+c.clientHeight/2)/c.scrollHeight;
  zoom=Math.min(450,Math.max(25,Math.round(value)));
  s.style.width=Math.max(30,Math.round((c.clientWidth-36)*zoom/100))+'px';
  $('scale').textContent=zoom+'%'; $('minus').disabled=zoom<=25;$('plus').disabled=zoom>=450;
  if(center){c.scrollLeft=x*c.scrollWidth-c.clientWidth/2;c.scrollTop=y*c.scrollHeight-c.clientHeight/2}
}
$('plus').onclick=()=>scale(zoom*1.25);
$('minus').onclick=()=>scale(zoom/1.25);
$('scale').onclick=()=>{scale(100,false);$('canvas').scrollTo(0,0)};
$('fit').onclick=()=>{
  scale(Math.min(100,100*($('canvas').clientHeight-92)*imagePage.width/imagePage.height/($('canvas').clientWidth-36)),false);
  $('canvas').scrollTo(0,0);
};
$('large').onclick=()=>showMode(mode==='f'?lastMode:'f');
let drag=null;
$('canvas').onpointerdown=e=>{
  if(e.pointerType==='touch'||e.button!==0)return;
  const c=$('canvas');c.setPointerCapture(e.pointerId);c.classList.add('drag');
  drag=[c.scrollLeft+e.clientX,c.scrollTop+e.clientY];
};
$('canvas').onpointermove=e=>{if(drag)$('canvas').scrollTo(drag[0]-e.clientX,drag[1]-e.clientY)};
$('canvas').onlostpointercapture=()=>{drag=null;$('canvas').classList.remove('drag')};
function missing(){
  $('canvas').hidden=$('zoom').hidden=true;
  $('missing').hidden=false;
}
$('scan').onerror=missing;
function setImage(p){
  imagePage=p;
  $('pin').setAttribute('aria-pressed',pinned);
  $('pin').title=pinned?'Follow the transcription':'Hold this image while reading ahead';
  $('sync').textContent=pinned?'Image pinned':(hasScans&&mode.includes('f')?'Linked to scan '+p.scan:w.provider+' scan '+p.scan);
  $('external').href=$('visit').href=p.href;
  one('#external span').textContent='Scan '+p.scan;
  $('highlight').hidden=true;
  if(!images[p.seq]){missing();return}
  $('canvas').hidden=$('zoom').hidden=false;
  $('missing').hidden=true;
  $('scan').alt=w.title+', '+p.label+', '+w.provider+' scan '+p.scan;
  $('scan').src=images[p.seq];
  $('sheet').style.aspectRatio=p.width+'/'+p.height;
  scale(zoom,false);
  $('canvas').scrollTo(0,0);
}
$('pin').onclick=()=>{pinned=!pinned;setImage(pinned?imagePage:page);toast(pinned?'Facsimile pinned':'Facsimile follows text')};
function flash(rect,seq){
  if(!rect||!shown('f')||imagePage.seq!==seq||!hasScans)return;
  const [x,y,r,d]=rect, a=$('highlight'), c=$('canvas'), s=$('sheet');
  Object.assign(a.style,{left:x/imagePage.width*100+'%',top:y/imagePage.height*100+'%',
    width:(r-x)/imagePage.width*100+'%',height:(d-y)/imagePage.height*100+'%'});
  a.hidden=false;
  const dy=a.offsetTop+s.offsetTop-c.offsetTop;
  if(dy<c.scrollTop+18||dy+a.offsetHeight>c.scrollTop+c.clientHeight-73)c.scrollTop=dy-c.clientHeight*.37;
  if(zoom>100)c.scrollLeft=a.offsetLeft+a.offsetWidth/2-c.clientWidth/2;
}
function readingSettings(){
  dialog('Reading settings','<div class="options"><button id="smaller">A−</button><span id="size"></span><button id="bigger">A+</button><button id="spaces">Line spacing</button></div>'+
    [['showNotes','Show marginal notes inline',notes],['style','Retain printed italics',italic],['tags','Show linked terms and references',links],['details','Show page furniture and opening lines',prefixes],['lineOpt','Show line breaks',lined]].map(([id,l,on])=>
      '<label><input type="checkbox" id="'+id+'" '+(on?'checked':'')+'>'+l+'</label>').join('')+
    '<p class="weak">In continuous text, words split across lines are rejoined. Click a word to locate its line on the image.</p><button id="done" class="primary">Done</button>');
  function adjust(delta){
    size=Math.min(34,Math.max(16,size+delta));
    $('size').textContent=size+' px';
    $('app').style.setProperty('--readsize',size+'px');
  }
  adjust(0);
  $('smaller').onclick=()=>adjust(-1); $('bigger').onclick=()=>adjust(1);
  $('spaces').onclick=()=>{leading=leading===1.64?1.95:1.64;$('app').style.setProperty('--leading',leading)};
  $('panel').onchange=()=>{
    if(!$('showNotes'))return;
    notes=$('showNotes').checked;links=$('tags').checked;italic=$('style').checked;
    prefixes=$('details').checked;lined=$('lineOpt').checked;
    reconcileVisibility();draw();
  };
  $('done').onclick=close;
}
$('display').onclick=readingSettings;
$('lines').onclick=()=>{lined=!lined;draw();reveal(selected)};
// Resolve ranges against the same reading that the search function receives.
function rich(b){
  const active=found===b.id&&hitLang==='la';
  const ranges=active?results?.results.find(r=>r.id===b.id)?.ranges||[]:[];
  return CalovRender.rich(b,{lined,italic,links,ranges,hitOffset});
}
function visibleBlock(b){
  return b.role==='note'?notes:!['fw','prefix'].includes(b.role)||prefixes;
}
function reconcileVisibility(){
  if(found&&!visibleBlock(byId(found)))found=null;
  const block=byId(selected);
  if(block&&!visibleBlock(block)){
    selected=block.target||(page.seq===w.opening?w.openingPassage:onPage(page).find(visibleBlock)?.id)||page.id;
    $('highlight').hidden=true;
    updateHash(false);
    updateCitation();
  }
}
function openingControl(blocks,html,id){
  const hasOpening=blocks.some(b=>b.role==='prefix');
  if(!hasOpening&&!blocks.some(b=>b.role==='fw'))return html;
  const name=(prefixes?'Hide ':'Show ')+(hasOpening?'opening lines and page furniture':'page furniture');
  const ctrl='<div class="special furniture-control" lang="en"><button id="'+id+'" aria-expanded="'+prefixes+'">'+name+'</button></div>';
  return prefixes?ctrl+html:html+ctrl;
}
function toggleFurniture(e){
  const id=e.currentTarget.id;
  prefixes=!prefixes;
  reconcileVisibility();
  draw();
  $('reading').scrollTop=$('englishScroll').scrollTop=0;
  if(prefixes)$(id).focus({preventScroll:true});
  else $(id==='opening'?'reading':'englishScroll').focus({preventScroll:true});
}
function enMarkup(t,sourceID){
  const ranges=hitLang==='en'&&found===sourceID?results?.results.find(r=>r.id===sourceID)?.ranges||[]:[];
  let html='',cursor=0;
  for(const [start,end] of ranges){
    html+=esc(t.text.slice(cursor,start))+'<mark'+(start===hitOffset?' class="current-hit"':'')+'>'+esc(t.text.slice(start,end))+'</mark>';
    cursor=end;
  }
  return (html+esc(t.text.slice(cursor))).replace(/[\u0591-\u05f4]+(?: [\u0591-\u05f4]+)*/gu,'<bdi lang="he" dir="rtl">$&</bdi>')
    .replace(/[\u0370-\u03ff\u1f00-\u1fff]+(?: [\u0370-\u03ff\u1f00-\u1fff]+)*/gu,'<bdi lang="grc">$&</bdi>');
}
function drawEnglish(blocks,margin){
  if(!english)return;
  let html='';
  if(!blocks.length)html='<h1 class="heading">'+esc(page.label)+'</h1><div class="special">'+esc(page.description)+'</div>';
  if(page.indexHeading)html+='<h1 class="heading">'+esc(page.indexHeading)+' <em>· continued</em></h1>';
  for(const b of blocks){
    if(!visibleBlock(b))continue;
    const t=translations.get(b.id);
    let role=b.role==='note'?'margin':b.role==='chapter-heading'?'entry':b.role;
    const tag=role==='chapter'?'h1':['section','entry'].includes(role)?'h2':'p';
    let inner=t?enMarkup(t,b.id):'<em>Translation unavailable for this passage.</em>';
    if(role==='chapter'&&t&&found!==b.id){
      const i=t.text.indexOf('.');
      if(i>0)inner='<span class="cap">'+esc(t.text.slice(0,i+1))+'</span>'+esc(t.text.slice(i+1).trim());
    }
    if(!notes)for(const [j,n] of margin.entries()){
      if(n.target===b.id&&translations.has(n.id))inner+='<button class="fn" data-margin="'+n.id+'" aria-label="English marginal note '+(j+1)+'">'+(j+1)+'</button>';
    }
    if(t&&english.accepted&&english.accepted<translations.size)inner+='<small class="reviewState">'+esc(draft(t))+'</small>';
    if(t?.note)inner+='<button class="tn" data-tn="'+b.id+'" aria-label="Translator’s note" title="Translator’s note">†</button>';
    html+='<'+tag+' data-en="'+b.id+'" tabindex="0" class="'+role+'">'+inner+'</'+tag+'>';
  }
  $('translated').innerHTML=openingControl(blocks,html,'enOpening');
  if($('enOpening'))$('enOpening').onclick=toggleFurniture;
}
function pickEnglish(e){
  const el=e.target.closest('[data-en]');
  if(!el||!getSelection().isCollapsed)return;
  const b=byId(el.dataset.en);
  focusLang='en';
  selectBlock(b,0,true,'en');
  const n=e.target.dataset.margin;
  if(n){
    flash(byId(n).lines[0][2],b.seq);
    dialog('Printed marginal note','<p class="latin">'+esc(translations.get(n).text)+'</p><p lang="la">'+esc(byId(n).text)+'</p><button id="inline">Show notes in the text</button>');
    $('inline').onclick=()=>{notes=true;close();draw();reveal(n,'en');reveal(n)};
  }else if(e.target.dataset.tn){
    const t=translations.get(b.id);
    dialog('Translator’s note','<p>'+esc(t.note)+'</p><p class="weak">'+esc(folio(page))+' · '+esc(t.id)+' · '+esc(draft(t))+'</p>');
  }
}
$('translated').onclick=pickEnglish;
$('translated').onkeydown=e=>{if(e.key==='Enter'&&e.target.matches('[data-en]')){e.preventDefault();pickEnglish(e)}};
function draw(){
  $('lines').setAttribute('aria-pressed',String(lined));
  const blocks=onPage(page), margin=blocks.filter(b=>b.role==='note');
  let html='';
  if(!blocks.length)html='<h1 class="heading" lang="en">'+esc(page.label)+'</h1><div class="special" lang="en">'+esc(page.description||'No transcription is available for this page.')+'</div>';
  if(page.part==='body'&&!blocks.some(b=>b.role==='chapter')){
    html+='<h1 class="heading" lang="'+esc(w.language)+'">'+esc(page.label)+'</h1>';
  }
  if(page.indexHeading)html+='<h1 class="heading">'+esc(page.indexHeading)+' <em lang="en">· continued</em></h1>';
  const divided=blocks.find(b=>b.preceding);
  if(divided)html+='<div class="turn" lang="en"><button data-turn="'+divided.preceding+'">← Page '+esc(bySeq(divided.preceding).printed)+'</button> · The first letters here complete <em>'+esc(w.display.joinParts.join(''))+'</em> on the preceding page.</div>';
  for(const b of blocks){
    if(!visibleBlock(b))continue;
    let tag='p', cls=b.role, inner=rich(b);
    if(cls==='chapter'){
      tag='h1';
      const i=b.text.indexOf('.');
      if(i>0&&b.id!==found&&!lined)inner='<span class="cap" data-line="0">'+esc(b.text.slice(0,i+1))+'</span><span data-line="1">'+esc(b.text.slice(i+1).trim())+'</span>';
    } else if(cls==='section')tag='h2';
    else if(cls==='chapter-heading'){cls='entry';tag='h2'}
    else if(cls==='note')cls='margin';
    if(!notes) for (const [j,n] of margin.entries()){
      if(n.target===b.id)inner+='<button class="fn" data-note="'+n.id+'" aria-label="Marginal note '+(j+1)+'">'+(j+1)+'</button>';
    }
    html+='<'+tag+' data-b="'+b.id+'" tabindex="0" class="'+cls+'">'+inner+'</'+tag+'>';
  }
  const split=blocks.find(b=>b.continuation);
  if(split)html+='<div class="turn" lang="en">The last word continues across the page break. <button data-turn="'+split.continuation[0]+'">See '+esc(split.continuation[1])+' on page '+esc(bySeq(split.continuation[0]).printed)+' →</button></div>';
  if(blocks.some(b=>b.role!=='fw'&&b.text.endsWith('¬')))html+='<div class="turn" lang="en">The last word continues beyond this selection.</div>';
  $('article').innerHTML=openingControl(blocks,html,'opening');
  drawEnglish(blocks,margin);
  for (const button of all('[data-turn]'))button.onclick=()=>{
    const to=bySeq(button.dataset.turn);
    go(to);
    const block=onPage(to).find(b=>b.startOfWord||b.continuation);
    if(block){
      if(block.continuation)$('reading').scrollTop=$('reading').scrollHeight;
      selectBlock(block,block.continuation?block.lines.length-1:0);
    }
  };
  if($('opening'))$('opening').onclick=toggleFurniture;
}
function lineAt(b,offset=0){
  return b.lines.reduce((n,l,i)=>l[0]<=offset?i:n,0);
}
function reveal(id,lang='la'){
  const en=lang==='en',pane=$(en?'englishScroll':'reading');
  if(!pane.clientHeight)return;
  const el=one('[data-'+(en?'en':'b')+'="'+id+'"]');
  if(!el)return;
  const target=el.querySelector('.current-hit')||el.querySelector('mark')||el;
  const box=pane.getBoundingClientRect(),pos=target.getBoundingClientRect();
  if(pos.top<box.top||pos.top>box.bottom-65)pane.scrollTop+=pos.top-box.top-40;
}
function markSelected(indicate){
  for(const el of all('[data-b],[data-en]'))el.classList.toggle('chosen',indicate&&(el.dataset.b||el.dataset.en)===selected);
}
function selectBlock(b,line=0,indicate=true,lang='la'){
  if(!b)return;
  focusLang=lang;
  selected=b.id;
  markSelected(indicate);
  if(indicate)flash(b.lines[line]?.[2],b.seq);
  reveal(selected,lang==='en'?'la':'en');
  updateCitation();
  updateHash(false);
}
// Resolve a click to a printed line without putting a node boundary in a word.
function clickedLine(b,e){
  const run=e.target.closest('[data-start]')||e.target.querySelector('[data-start]');
  if(!run)return Number(e.target.closest('[data-line]')?.dataset.line||0);
  const start=Number(run.dataset.start);
  if(lined||e.type!=='click'||!e.detail)return lineAt(b,start);
  const {clientX:x,clientY:y}=e;
  const caret=document.caretPositionFromPoint?.(x,y);
  const range=caret?null:document.caretRangeFromPoint?.(x,y);
  const node=caret?.offsetNode||range?.startContainer;
  const offset=caret?.offset??range?.startOffset;
  if(node?.nodeType!==Node.TEXT_NODE||!run.contains(node))return lineAt(b,start);
  return lineAt(b,start+Math.min(offset,node.length-1));
}
function chooseText(el,e){
  const b=byId(el.dataset.b);
  selectBlock(b,clickedLine(b,e));
  const ref=b.links?.find(r=>r.id===e.target.closest('[data-ref]')?.dataset.ref);
  if(ref){
    const target=ref.target;
    const isErratum=ref.kind==='erratum';
    dialog(isErratum?'Printed correction':'Printed index reference',
      '<p class="weak">'+esc(reviewLabel(ref))+' · '+esc(ref.id)+'</p><p>'+esc(ref.note)+'</p>'+
      (ref.reading?'<p>The transcription reads <em lang="'+esc(w.language)+'">'+esc(ref.reading)+'</em>.</p>':'')+
      '<button class="primary" id="compare">Compare '+esc(folio(pageOf(target)).toLowerCase())+' →</button>');
    $('compare').onclick=()=>{
      returnAction=()=>{returnAction=null;visit(b.id)};
      $('return').lastChild.textContent=isErratum?'Errata':'Index';
      results=ref.reading?CalovSearch.query(searchable,{form:ref.reading,partial:true,caseSensitive:true}):null;
      visit(target,results?.results.find(r=>r.id===target));
    };
  }else if(e.target.closest('[data-note]')){
    const n=byId(e.target.closest('[data-note]').dataset.note);
    flash(n.lines[0][2],n.seq);
    dialog('Printed marginal note','<p class="latin" lang="'+esc(w.language)+'">'+esc(n.text)+'</p><p class="weak">'+esc(folio(page))+' · '+esc(n.id)+'</p><button id="inline">Show notes in the text</button>');
    $('inline').onclick=()=>{notes=true;close();draw();reveal(n.id)};
  }
  else if(e.target.closest('[data-entity]'))entity(e.target.closest('[data-entity]').dataset.entity);
}
$('article').onclick=e=>{
  const el=e.target.closest('[data-b]');
  if(el&&getSelection().isCollapsed) chooseText(el,e);
};
$('article').onkeydown=e=>{
  if(e.key==='Enter'&&e.target.matches('[data-b]')){e.preventDefault();chooseText(e.target,e)}
  if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-entity],[data-ref]')){
    e.preventDefault();
    if(!e.repeat)chooseText(e.target.closest('[data-b]'),e);
  }
};
function updateHash(push){
  const hash='#'+(selected||page.id);
  if(location.hash===hash)return;
  try{history[push?'pushState':'replaceState'](null,'',hash)}catch{}
}
function go(p, target='', push=true, match=null){
  if(!p)return;
  close();
  if(small())contents(false);
  const first=onPage(p).find(b=>!['fn','note','prefix','fw'].includes(b.role));
  page=p;
  selected=target || (p.seq===w.opening?w.openingPassage:first?.id)||p.id;
  found=match?.id||null;
  hitLang=match?.language||'la';
  focusLang=found?hitLang:(shown('e')&&!shown('t')?'en':'la');
  hitOffset=match?.offset??match?.ranges[0]?.[0]??0;
  if(['note','prefix','fw'].includes(byId(target)?.role)) {
    if(byId(target).role==='note')notes=true;
    else prefixes=true;
  }
  $('folio').textContent=folio(p);
  $('location').textContent=w.volumeLabel+'  /  '+p.chapter;
  $('location').setAttribute('aria-label', 'Choose passage in '+p.chapter);
  $('prev').disabled=p===pages[0];$('next').disabled=p===pages.at(-1);
  for(const e of all('[data-page]')){
    if(Number(e.dataset.page)===p.seq)e.setAttribute('aria-current','page');
    else e.removeAttribute('aria-current');
  }
  if(!pinned)setImage(p);
  if(match&&byId(target)?.continuation)lined=false;
  draw();
  $('reading').scrollTop=$('englishScroll').scrollTop=0;
  if(target&&byId(target)){
    const b=byId(target);
    reveal(target);
    reveal(target,'en');
    flash(b.lines[lineAt(b,hitLang==='en'?0:hitOffset)][2],b.seq);
    markSelected(true);
  }
  updateCitation();
  $('return').hidden=!returnAction;

  updateHash(push);
}
function visit(id,match=null){
  if(match?.language==='en'){
    if(!shown('e'))showMode(phone()?'e':mode+'e');
  }else if(!shown('t'))showMode(shown('e')&&!phone()?'te':'t');
  go(pageOf(id),id,true,match);
}
function step(direction){go(pages[pages.indexOf(page)+direction])}
$('prev').onclick=()=>step(-1);
$('next').onclick=()=>step(1);
$('home').onclick=e=>{e.preventDefault();go(bySeq(w.opening))};
$('location').onclick=()=>{
  const en=focusLang==='en';
  const blocks=onPage(page).filter(b=>b.role!=='fw'&&(!en||translations.has(b.id)));
  if(!blocks.length){cite();return}
  dialog('Select a passage',blocks.map(b=>'<button class="row result" data-pick="'+b.id+'"><small>'+esc(b.id)+' · '+esc(b.role)+'</small>'+esc((en?translations.get(b.id):b).text.slice(0,95))+(b.text.length>95?'…':'')+'</button>').join(''));
  all('[data-pick]').forEach(btn=>btn.onclick=()=>visit(btn.dataset.pick,en?{id:btn.dataset.pick,language:'en',ranges:[]}:null));
};
function loadAddress(){
  const id=location.hash.slice(1), p=pageOf(id);
  go(p||bySeq(w.opening),byId(id)?id:'',false);
}
one('.skip').onclick=e=>{e.preventDefault();contents(false);if(!shown('t'))showMode('t');$('reading').focus()};
window.addEventListener('popstate',loadAddress);
function save(name,text,type){
  const url=URL.createObjectURL(new Blob([text],{type}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
}
function updateCitation(){
  if(english){
    const t=translations.get(selected);
    $('enInfo').querySelector('span').textContent=t?(t.status==='accepted'?'Reviewed':'AI draft'):'Status';
  }
  $('article').dataset.cite=citation(false);
  $('translated').dataset.cite=citation(true);
  $('app').classList.toggle('print-en',focusLang==='en'&&translations.has(selected));
}
function citation(en=focusLang==='en'){
  const t=en&&translations.get(selected);
  const credit=t?' English translation by '+english.agent+', v'+english.version+
    ' ('+draft(t)+'), '+t.id+'. ': ' ';
  return w.author+', '+w.title+', vol. '+w.volume+' ('+w.imprint+'), '+page.group+', '+page.chapter+
    (page.printed?', p. '+page.printed:', unnumbered')+'. Wisconsin Lutheran Seminary Library, pilot '+w.edition+
    ', '+(selected||page.id)+'.'+credit+w.institution+', '+w.shelfmark+', scan '+page.scan+'. '+page.href;
}
function cite(){
  const t=translations.get(selected);
  const en=t&&focusLang==='en';
  const b=en?t:byId(selected);
  dialog('Cite this passage','<p class="weak">Select a paragraph in either language to change the citation. This pilot has no permanent public URL.</p>'+
    (t?'<div class="options"><button id="citeLatin" aria-pressed="'+!en+'">Latin</button><button id="citeEn" aria-pressed="'+!!en+'">English</button></div>':'')+
    (b?'<blockquote lang="'+(en?'en':esc(w.language))+'">'+esc(b.text.slice(0,155))+(b.text.length>155?'…':'')+'</blockquote>':'')+
    '<textarea rows="7" readonly id="citation" aria-label="Citation">'+esc(citation())+'</textarea>'+
    '<div class="options"><button class="primary" id="copy">Copy citation</button><button id="csl">CSL-JSON</button><button id="print">Print page</button></div>'+
    '<p class="weak">Local reference in this file</p><input id="ref" type="text" readonly aria-label="Local passage reference" value="#'+esc(selected)+'">');
  if(t){
    $('citeLatin').onclick=()=>{focusLang='la';updateCitation();cite()};
    $('citeEn').onclick=()=>{focusLang='en';updateCitation();cite()};
  }
  $('ref').onclick=e=>e.target.select();
  $('copy').onclick=async()=>{
    $('citation').select();
    try{await navigator.clipboard.writeText(citation());$('copy').textContent='Copied'}
    catch{$('copy').textContent=document.execCommand('copy')?'Copied':'Select and copy'}
  };
  $('csl').onclick=()=>save((b?.id||selected)+'.json',JSON.stringify([{id:b?.id||selected,type:'book',title:w.title,
    language:en?'en':w.language,translator:en?[{literal:english.agent}]:undefined,
    author:[w.authorName],issued:{'date-parts':[[w.year]]},volume:w.volume,page:page.printed||undefined,
    URL:page.href,edition:en?english.version:w.edition,note:citation()}],null,2),'application/json');
  $('print').onclick=()=>{close();window.print()};
}
$('cite').onclick=cite;
function translationInfo(){
  if(!english)return '';
  return '<p>English '+esc(english.version)+' · '+esc(english.agent)+' · '+esc(english.date)+'</p>'+
    '<p>AI generated this translation from the human transcription during file processing and entity linking. '+
    english.accepted+' of '+english.total+' blocks have received editorial approval. '+
    (data.reviewedOnly?'This build shows only accepted blocks.':'Unreviewed blocks are drafts.')+'</p>'+
    '<p>Select a paragraph to compare languages. Numbers open printed marginal notes. A dagger (†) opens a translator’s note. The Latin is the reference text.</p>';
}
function glossary(){
  const list=english.glossary;
  dialog('English translation',translationInfo()+(list?'<h3>Working glossary · '+esc(list.version)+'</h3><dl>'+
    list.terms.map(x=>'<dt><i>'+esc(x.term)+'</i> · '+esc(x.english)+'</dt><dd>'+esc(x.note)+'</dd>').join('')+'</dl>':''));
}
$('enInfo').onclick=glossary;
function about(){
  dialog('About this edition',
    '<p class="latin"><em>'+esc(w.title)+'</em></p><p>'+esc(w.author)+' · '+esc(w.imprint)+'<br>'+esc(w.volumeLabel)+' · '+pages.length+' selected pages · Pilot '+esc(w.edition)+'</p>'+
    '<div class="options"><button class="primary" id="xml">Latin TEI</button>'+
    ($('englishXML').textContent?'<button id="downloadEnglish">English TEI</button>':'')+'<button id="json">Reading data</button><button id="help">Reader guide</button></div>'+
    '<h3>Text and responsibility</h3><p>Wisconsin Lutheran Seminary Library coordinated the human transcription with assistance from Transkribus. AI processed the exported files, helped encode the text, identified named entities and theological terms, and proposed links to passages, Scripture and the printed indexes. These annotations are separate from the human transcription. A later AI check for transcription errors and editorial decisions on any corrections are still planned.</p>'+
    '<p>Continuous reading rejoins words and hides running heads and catchwords. The printed abbreviation is preferred to its expansion. Marginal notes retain their own anchors. Individual credits and reuse terms are pending.</p>'+
    (english?'<h3>English translation</h3>'+translationInfo()+'<button id="terms">Translation and glossary</button>':'')+
    '<h3>AI annotations</h3><p>'+esc(run.agent)+' · '+esc(run.date)+'<br>'+esc(run.id)+'</p>'+
    '<p>This view includes '+authorities.length+' index records, '+countBy('mentions')+' marked occurrences, '+countBy('topics')+' subject assignments and '+countBy('links')+' cross-references. '+
    (data.reviewedOnly?'Only accepted annotations are shown.':'Proposals are labeled for review. Use the Index to inspect them.')+' Coverage is selective. Reading data includes the evidence and run identifiers.</p>'+
    '<h3>Source and images</h3><p>'+esc(w.imageCredit)+' Shelfmark '+esc(w.shelfmark)+'. <a href="'+esc(w.source)+'" target="_blank" rel="noopener">View the source volume ↗</a></p>'+
    (notice?'<p>For private editorial review. Keep this file with the source notice. Do not redistribute the images while WLS confirms the terms.</p><details><summary>'+provider+'’s original notice</summary><img id="notice" alt="'+provider+' source information and original conditions of use"></details>':'<p>The text build contains no page images.</p>')+
    '<h3>Technology and coverage</h3><p>The static reader is generated from TEI P5. All '+passages.reduce((count,b)=>count+b.lines.length,0)+' pilot lines were compared with the PAGE XML export. The export’s PAGE checksums differ from the METS values. This is a provisional edition. Search excludes page furniture. Its linked index is selective.</p>'+
    '<p>Opening an external source sends a request to that site. The reader itself requires no network, analytics or account.</p>'+
    '<p><a href="'+esc(w.handbook)+'" target="_blank" rel="noopener">Editorial handbook ↗</a></p>');
  if($('notice'))$('notice').src=notice;
  if($('terms'))$('terms').onclick=glossary;
  if($('downloadEnglish'))$('downloadEnglish').onclick=()=>save('translation.en.xml',Uint8Array.from(atob($('englishXML').textContent),c=>c.charCodeAt(0)),'application/xml');
  $('xml').onclick=()=>save('source.xml',Uint8Array.from(atob($('master').textContent),c=>c.charCodeAt(0)),'application/xml');
  $('json').onclick=()=>save(fileBase+'-reading-data.json',JSON.stringify(data,null,2),'application/json');
  $('help').onclick=()=>dialog('Reader guide','<p>Use Contents to select a leaf. The arrows move between sample pages, which are sometimes far apart in the book. Use View to compare panes or read one at a time.</p><p>Select a word to locate its source line. Highlighted words open proposed identifications. Superscript numbers reveal the printed marginalia. Use Show or Hide at the edge of the text to toggle opening lines and page furniture. Aa also controls both readings. Use browser Find for the visible page in continuous view. To find words across the sample, choose a language in Search. In the Index, search by label, original wording or Scripture reference and narrow by type.</p><p>Use / to search, the left and right arrow keys to move between samples, and Escape to close dialogs. Drag the divider or use its arrow keys. Zoom is relative to the available width. Drag or scroll a magnified scan to pan it.</p><p>Report corrections to the WLS Library with the passage ID shown under Cite.</p>');
}
$('about').onclick=$('status').onclick=about;
const searchable={passages:passages.filter(b=>b.role!=='fw')};
const englishCorpus={passages:searchable.passages.filter(b=>translations.has(b.id)).map(b=>{
  const t=translations.get(b.id);
  return {id:b.id,seq:b.seq,volume:b.volume,part:b.part,text:t.text,translationId:t.id,status:t.status};
})};
function snippet(b,range){
  const [a,z]=range||[0,0];
  return (a>39?'…':'')+esc(b.text.slice(Math.max(0,a-39),a))+
    (z?'<mark>'+esc(b.text.slice(a,z))+'</mark>':'')+
    esc(b.text.slice(z,z+83))+(b.text.length>z+83?'…':'');
}
function listResults(q,label,back){
  // Store the exact query and coverage with any exported results.
  const en=q.language==='en';
  const corpus=en?englishCorpus:searchable;
  const lookup=id=>corpus.passages.find(b=>b.id===id);
  results=CalovSearch.query(corpus,q);
  const unit=q.concept&&q.mode!=='mentions'?'passage':'match';
  const html=results.results.flatMap(r=>{
    const b=lookup(r.id),p=bySeq(b.seq);
    const snippets=(q.concept&&q.mode!=='mentions')||!r.ranges.length?[r.ranges[0]]:r.ranges;
    return snippets.map((range,i)=>'<button class="row result" data-hit="'+esc(b.id)+'" data-offset="'+(range?.[0]||0)+'"><small>'+esc(folio(p)+(en?' · English · '+b.status:'')+' · '+p.label+' · '+b.part+(snippets.length>1?' · '+(i+1)+' of '+snippets.length:''))+'</small>'+snippet(b,range)+'</button>');
  }).join('');
  $('hits').innerHTML='<p class="weak" role="status">'+results.hits+' '+unit+(results.hits===1?'':unit==='match'?'es':'s')+' in the '+esc(w.volumeLabel)+' sample'+
    (results.hits?' · <button id="export">Export</button>':'')+'</p>'+html;
  all('[data-hit]').forEach(btn=>btn.onclick=()=>{
    const hit=results.results.find(r=>r.id===btn.dataset.hit);
    returnAction=back;
    $('return').lastChild.textContent='Results';
    visit(hit.id,{...hit,language:en?'en':'la',offset:Number(btn.dataset.offset)});
  });
  if($('export'))$('export').onclick=()=>{
    const items=results.results.map(r=>({...r,page:bySeq(byId(r.id).seq),text:lookup(r.id).text,translationId:lookup(r.id).translationId,status:lookup(r.id).status}));
    save(fileBase+'-search.json',JSON.stringify({label,snapshot:w.snapshot,language:en?'en':'la',translationVersion:en?english.version:undefined,query:q,annotationRun:run.id,reviewedOnly:data.reviewedOnly,coverage:w.coverage+' No inferred zeros in other volumes.',hits:results.hits,items},null,2),'application/json');
  };
}
function search(initial='',part='all',partial=true,fold=true,language=shown('e')&&focusLang==='en'?'en':'la'){
  dialog('Search the text','<input type="search" id="term" placeholder="Find a word or phrase…" aria-label="Search the selected text" dir="auto" maxlength="180">'+
    '<div class="options"><select aria-label="Search language" id="language"><option value="la">Latin</option>'+
    (english?'<option value="en">English</option>':'')+'</select><select id="scope" aria-label="Search in"><option value="all">All samples</option><option value="body">Body text</option><option value="margin">Margins</option><option value="index">Indexes</option><option value="front">Title page</option><option value="errata">Errata</option></select>'+
    '<label><input type="checkbox" id="whole">Whole words</label><label><input type="checkbox" id="fold">Fold variants</label></div>'+
    '<div id="hits"></div>');
  $('language').value=language;$('term').value=initial;$('scope').value=part;$('whole').checked=!partial;$('fold').checked=fold;
  function run(){
    const val=$('term').value.trim(), scope=$('scope').value, sub=!$('whole').checked, norm=$('fold').checked;
    const lang=$('language').value;
    if(!val){
      $('hits').innerHTML='<p class="weak">'+esc(w.coverage)+' Variant matching ignores accents and expands common ligatures. For linked names and subjects, open the Index.</p><div class="options">'+
        (lang==='en'?['practical habit','predestination','knowledge of salvation','archetypal']:w.exampleSearches).map(t=>'<button data-example>'+esc(t)+'</button>').join('')+'</div>';
      all('[data-example]').forEach(btn=>btn.onclick=()=>{$('term').value=btn.textContent;run()});
    }else listResults({form:val,part:scope,partial:sub,fold:norm,language:lang},val,()=>search(val,scope,sub,norm,lang));
  }
  $('panel').onchange=run;
  $('term').oninput=run;
  $('term').onkeydown=e=>{if(e.key==='Enter')one('[data-hit]')?.click()};
  run();$('term').focus();
}
const filterIndex=CalovSearch.createIndex(authorities);
const indexKinds=[...new Set(authorities.map(a=>a.kind))].sort();
let indexQuery='',indexType='';
function index(){
  const printed=pages.find(p=>p.part==='index');
  dialog('Index of selected passages',
    '<input id="indexQuery" type="search" aria-label="Search index" placeholder="Search names, terms or references…" dir="auto" maxlength="180">'+
    '<div class="options"><select id="category" aria-label="Filter index by type"><option value="">All types</option>'+
    indexKinds.map(k=>'<option>'+esc(k)+'</option>').join('')+'</select>'+
    '<button id="resetIndex">Reset</button>'+(printed?'<button id="printed">Open '+esc(printed.label)+' →</button>':'')+'</div>'+
    '<p class="weak">'+(data.reviewedOnly?'Only editor-accepted records are included.':'AI proposals for editorial review.')+' Coverage is limited to this sample.</p>'+
    '<div role="status" id="indexCount"></div><div id="indexRows"></div><button id="moreIndex" hidden>Show more</button>');
  if(printed)$('printed').onclick=()=>go(printed);
  const query=$('indexQuery'),kind=$('category'),rows=$('indexRows'),more=$('moreIndex');
  query.value=indexQuery;
  kind.value=indexType;
  let matches,shownCount;
  function append(){
    const batch=matches.slice(shownCount,shownCount+50);
    rows.insertAdjacentHTML('beforeend',batch.map(({record:a,matchedForm})=>
      '<button class="row" data-record="'+esc(a.id)+'"><span>'+esc(a.label)+
        (matchedForm?'<small><bdi>'+esc(matchedForm)+'</bdi></small>':'')+'</span><small>'+esc(a.kind)+'</small></button>'
    ).join(''));
    shownCount+=batch.length;
    more.hidden=shownCount>=matches.length;
    $('indexCount').textContent=!authorities.length?'No index records are available for this selection.':
      !matches.length?'No matches. Try another spelling or reset the filters.':
      (more.hidden?'':shownCount+' of ')+matches.length+(matches.length===1?' entry':' entries');
  }
  function filter(){
    indexQuery=query.value;
    indexType=kind.value;
    $('resetIndex').disabled=!indexQuery&&!indexType;
    rows.replaceChildren();
    matches=filterIndex(indexQuery,indexType);
    shownCount=0;
    append();
  }
  more.onclick=()=>{
    const first=shownCount;
    append();
    rows.children[first]?.focus();
  };
  rows.onclick=e=>{
    const row=e.target.closest('[data-record]');
    if(row)entity(row.dataset.record);
  };
  query.oninput=kind.onchange=filter;
  query.onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing)rows.firstElementChild?.click();
  };
  $('resetIndex').onclick=()=>{query.value=kind.value='';filter();query.focus()};
  filter();
  query.focus();
}
function entity(code,mode='either'){
  const a=authorities.find(a=>a.id===code);
  if(!a)return;
  dialog(a.label,'<p class="weak">'+esc(a.kind)+' · '+esc(reviewLabel(a))+'<br>'+esc(run.id)+' / '+esc(a.id)+'</p><p>'+esc(a.info)+'</p>'+
    '<div class="options"><button id="allIndex">← Index</button>'+
    (a.kind==='Concept'?'<select id="kind" aria-label="Concept search mode"><option value="either">All linked passages</option><option value="mentions">Mentions</option><option value="discussion">All discussions</option><option value="main-treatment">Main treatments</option><option value="reference">Passing references</option></select>':'')+'</div><div id="hits"></div>');
  $('allIndex').onclick=index;
  if($('kind')){
    $('kind').value=mode;
    $('kind').onchange=()=>{entity(code,$('kind').value);$('kind').focus()};
  }
  const q=a.kind==='Concept'?{concept:code,mode}:{entity:code};
  if(mode==='main-treatment'||mode==='reference'){q.mode='discussion';q.role=mode}
  listResults({...q,review:data.reviewedOnly?'accepted':'all'},a.label,()=>entity(code,mode));
}
$('search').onclick=()=>search();
$('browse').onclick=index;
$('return').onclick=()=>returnAction?.();
window.addEventListener('keydown',e=>{
  if($('modal').open||e.altKey||e.ctrlKey||e.metaKey||e.target=== $('divider')||e.target===$('canvas'))return;
  if(e.key==='/'){e.preventDefault();search()}
  if(e.key==='Escape'&&small())contents(false);
  if(small()&&!$('app').classList.contains('closed'))return;
  if(e.key==='ArrowRight')step(1);
  if(e.key==='ArrowLeft')step(-1);
});
let wasSmall=small();
window.addEventListener('resize',()=>{
  if(wasSmall!==small()){wasSmall=small();contents(!small())}
  scale(zoom,false);
});
$('app').hidden=false;
$('fallback').hidden=true;
contents(!small());
showMode(defaultMode());
loadAddress();
})();
