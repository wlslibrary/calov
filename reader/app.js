function startReader(data){
'use strict';
const $ = id => document.getElementById(id);
const one = s => document.querySelector(s);
const all = s => Array.from(document.querySelectorAll(s));
const {esc,reviewLabel}=CalovRender;
const volume=data.work.full?CalovVolume.create(data):null;
const images = JSON.parse($('pictures').textContent);
const {work:w,passages,authorities} = data;
const pages = w.pages;
const readerEdition = w.audience==='reader';
const coverage = readerEdition
  ? w.volumeLabel+' · '+Number(w.counts.textPages).toLocaleString('en-US')+' leaves with text and translation.'
  : w.coverage;
const english = w.english;
const translations = volume?.translations || new Map(w.translations.map(t=>[t.ids[0],t]));
const translationCount = english?.translated ?? w.translations.length;
const translator = t => t.agent || english.agent;
const draft = t => t?.status==='accepted'?'editor reviewed':'AI draft, pending editorial review';
let focusLang='la', hitLang='la', lastMode='tf';
const defaultMode = () => phone()?'t':(english?'te':(hasScans?'tf':'t'));
const run = data.annotationRun;
const countBy = key => w.counts?.[key]??passages.reduce((count,b)=>count+(b[key]?.length||0),0);
const provider = esc(w.provider);
const gdz=w.provider==='Göttingen';
const holdingLibrary=gdz?'Göttingen State and University Library (SUB Göttingen)':w.institution;
const sourcePPN=gdz&&w.source.match(/PPN[0-9]+[0-9X]/)?.[0];
const sourcePurl=sourcePPN?'https://resolver.sub.uni-goettingen.de/purl?'+sourcePPN:w.source;
if(gdz){
  const link=document.createElement('a');
  link.id='scanCredit';
  link.href=sourcePurl;
  link.target='_blank';
  link.rel='noopener noreferrer';
  link.textContent='SUB Göttingen · '+w.shelfmark;
  link.title=holdingLibrary+' · '+w.shelfmark;
  $('fac').append(link);
  w.source=sourcePurl;
  w.imageCredit='Provided by: '+holdingLibrary+', '+w.shelfmark+'. '+sourcePurl;
}
const media=volume?CalovMedia.create(w,images,()=>setImage(imagePage)):null;
const fileBase = w.slug+'-v'+w.volume;
const hasScans = !!media||!!images[w.opening];
const bySeq = volume?.bySeq||(seq => pages.find(p=>p.seq===Number(seq)));
const byId = volume?.byId||(id=>passages.find(b=>b.id===id));
const onPage = volume?.onPage||(p=>passages.filter(b=>b.seq===p.seq));
const scanLabel=p=>p.scan==null?'Source notice':'Scan '+p.scan+(p.scanStatus==='inferred'?'*':'');
const folio = p => p.printed ? 'Page '+p.printed : scanLabel(p);
const pageOf = volume?.pageOf||(id=>bySeq(byId(id)?.seq) || pages.find(p=>p.id===id));
const phone = () => matchMedia('(max-width:670px)').matches;
const small = () => matchMedia('(max-width:1050px)').matches;
const paneIds={t:'latin',e:'translation',f:'fac'};
const paneNames={t:w.languageName,e:'English',f:'Facsimile'};
const shown = key => !$(paneIds[key]).hidden;
if(readerEdition){
  $('app').classList.add('readerEdition');
  $('status').firstChild.textContent='About this edition ';
  $('enInfo').setAttribute('aria-label','English translation, glossary and notes');
}
let page=bySeq(w.opening), imagePage=page, selected, pinned=false, mode='', ratio=52, zoom=100;
let lined=false, notes=false, links=true, prefixes=false, italic=false, size=20, leading=1.64, showRoles=false;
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
const outline=pages.filter(p=>!volume||p.toc);
for(const p of outline){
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
  if(volume)return CalovVolume.chooser(w,dialog,go,page);
  dialog('Go to a page','<p class="weak">Selected pages in reading order. Printed numbers differ from '+provider+'’s scan sequence.</p>'+
    pages.map(p=>'<button class="row" data-jump="'+p.seq+'"><span>'+esc(p.label)+'</span><small>'+esc((p.printed?'p. '+p.printed+' · ':'')+'Scan '+p.scan)+'</small></button>').join(''));
  all('[data-jump]').forEach(e=>e.onclick=()=>go(bySeq(e.dataset.jump)));
}
$('jump').onclick=listPages;
$('volumes').onclick=()=>{
  const related=volume&&!w.offline?(w.relatedVolumes||[]):[];
  dialog('Volumes in this edition','<p>'+esc(coverage)+'</p>'+
    (!readerEdition&&w.review3?'<h3>Review 3</h3><p>Follow a printed reference in either language to compare its proposed destination. Use Index to find names, concepts and Scripture shared with other volumes. Open editorial notes on individual pages to inspect uncertain readings.</p>':'')+
    '<button class="row" id="select-volume" aria-current="page"><span>'+esc(w.volumeLabel)+' · '+esc(w.year)+'</span>Browse pages →</button>'+
    related.filter(v=>/^\/(v\d{2}\/)?$/.test(v.href)).map(v=>
      '<a class="row" href="'+esc(v.href)+'"><span>'+esc(v.label)+'</span>Open volume →</a>').join('')+
    '<p class="weak">'+(readerEdition?'Search covers the open volume. The Index also links to passages in other volumes.':'Search covers only this selection.')+'</p>');
  $('select-volume').onclick=listPages;
};
// Mode controls visibility. Keep the preferred order separate so citations,
// language switches and the pinned image do not depend on screen position.
const orderKey='calov.paneOrder.v1';
let preferredOrder='';
try{
  const saved=localStorage.getItem(orderKey);
  if(saved?.length===3 && [...saved].sort().join('')==='eft')preferredOrder=saved;
}catch{} // Storage can be unavailable, particularly for a local HTML file.
function saveOrder(order){
  preferredOrder=order;
  try{
    if(order)localStorage.setItem(orderKey,order);
    else localStorage.removeItem(orderKey);
  }catch{} // The current tab still keeps the order.
}
const paneOrder=()=>[...(preferredOrder||(mode==='fe'?'tfe':'tef'))];
const visiblePanes=()=>paneOrder().filter(k=>mode.includes(k));
const stacked=()=>getComputedStyle($('panes')).flexDirection==='column';
const orderLabel=()=>visiblePanes().map(k=>paneNames[k]).join(', ');
function arrangePanes(){
  const host=$('panes'), keys=visiblePanes();
  host.className=keys.length===3?'triple':keys.length===2?'split':'';
  // Keep the DOM, visual and keyboard reading orders identical. The divider
  // resizes the first visible pane regardless of its language.
  const nodes=keys.map(k=>$(paneIds[k]));
  nodes.splice(1,0,$('divider'));
  nodes.forEach((node,i)=>{
    const next=host.children[i];
    if(next!==node)host.insertBefore(node,next);
  });
  renderOrderControls();
}
function orderButtons(key,index,keys,vertical){
  const directions=vertical?['up','down']:['left','right'];
  return directions.map((direction,i)=>{
    const delta=i?1:-1,label=esc('Move '+paneNames[key]+' '+direction);
    return '<button type="button" data-pane="'+key+'" data-step="'+delta+'" title="'+label+'" aria-label="'+label+'"'+
      (keys[index+delta]?'':' disabled')+'><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+
      (i?'M4 12h16m-7-7 7 7-7 7':'M20 12H4m7-7-7 7 7 7')+'"/></svg></button>';
  }).join('');
}
for(const id of Object.values(paneIds)){
  $(id).querySelector('.rail h2').insertAdjacentHTML('afterend','<span class="paneMoves"></span>');
}
function renderOrderControls(){
  const keys=visiblePanes(),vertical=stacked();
  $('panes').classList.toggle('stacked',vertical);
  const editor=$('paneOrder');
  if(editor){
    editor.classList.toggle('stacked',vertical);
    $('orderDirection').textContent=vertical?'Top to bottom':'Left to right';
    editor.innerHTML=keys.map((k,i)=>'<li><strong>'+esc(paneNames[k])+'</strong><span class="paneMoves">'+
      orderButtons(k,i,keys,vertical)+'</span></li>').join('');
  }
  for(const [k,id] of Object.entries(paneIds)){
    $(id).querySelector('.paneMoves').innerHTML=keys.length>1&&keys.includes(k)?orderButtons(k,keys.indexOf(k),keys,vertical):'';
  }
  all('.paneMoves button').forEach(b=>b.onclick=()=>movePane(b));
}
function movePane(button){
  const {pane:key,step}=button.dataset,keys=visiblePanes(),other=keys[keys.indexOf(key)+Number(step)];
  if(!other)return;
  const inDialog=!!button.closest('#paneOrder');
  const order=paneOrder(),a=order.indexOf(key),b=order.indexOf(other);
  [order[a],order[b]]=[order[b],order[a]];
  // Reposition existing nodes without reloading a scan or resetting a passage.
  const offsets=['reading','englishScroll','canvas'].map(id=>[$(id),$(id).scrollLeft,$(id).scrollTop]);
  saveOrder(order.join(''));
  arrangePanes();
  if(shown('f'))scale(zoom,false);
  for(const [el,x,y] of offsets)el.scrollTo(x,y);
  const scope=inDialog?'#paneOrder':'#panes';
  const selector=scope+' [data-pane="'+key+'"]:enabled';
  (one(selector+'[data-step="'+step+'"]')||one(selector))?.focus({preventScroll:true});
  if(inDialog)$('orderAnnounce').textContent=orderLabel();
  else toast(orderLabel());
}
function showMode(m){
  if(!translationCount) m=m.replace('e','');
  if(!hasScans&&m==='tf') m='t';
  mode=m||'t';
  for (const [k,v] of Object.entries(paneIds)) $(v).hidden=!mode.includes(k);
  arrangePanes();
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
  if(shown('f')){if(media)setImage(imagePage);else scale(zoom,false)}
  $('reading').tabIndex=shown('t')?0:-1;
  $('sync').textContent=pinned?'Image pinned':(hasScans&&shown('f')?'Linked to '+scanLabel(page).toLowerCase():w.provider+' '+scanLabel(page).toLowerCase());
}
function chooseMode(){
  const choices=[['t','Transcription'],['f',hasScans?'Facsimile':w.provider+' link']];
  if(hasScans)choices.push(['tf','Latin and facsimile']);
  if(english){
    choices.push(['e','English only'],['te',w.languageName+' and English']);
    if(hasScans)choices.push(['fe','Facsimile and English'],['tfe','All three']);
  }
  dialog('Reading panes','<div class="options">'+choices.map(([k,l])=>
    '<button data-mode="'+k+'" aria-pressed="'+(k===mode)+'">'+esc(l)+'</button>').join('')+'</div>'+
    (mode.length>1?'<div class="orderHead"><h3 id="orderHeading">Pane order</h3><small id="orderDirection"></small></div>'+
      '<ol id="paneOrder" aria-labelledby="orderHeading"></ol><span id="orderAnnounce" role="status"></span>':
      '<p class="weak">Choose two or three panes to arrange them.</p>')+
    (readerEdition?'':english?'<p class="weak">English '+esc(english.version)+' · '+(english.accepted===english.total?'Editor reviewed':'AI translation for editorial review')+'</p>':'<p class="weak">No English passages are available in this build.</p>')+
    '<div class="options layoutActions"><button id="resetView">Reset layout</button><button id="doneView" class="primary">Done</button></div>');
  renderOrderControls();
  $('doneView').onclick=close;
  all('[data-mode]').forEach(e=>e.onclick=()=>{showMode(e.dataset.mode);close()});
  $('resetView').onclick=()=>{saveOrder('');resize(52);pinned=false;showMode(defaultMode());setImage(page);scale(100);close()};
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
  if(media&&shown('f'))media.zoom(imagePage,zoom,missing);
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
if(!media)$('scan').onerror=missing;
function setImage(p){
  imagePage=p;
  $('pin').setAttribute('aria-pressed',pinned);
  $('pin').title=pinned?'Follow the transcription':'Hold this image while reading ahead';
  $('sync').textContent=pinned?'Image pinned':(hasScans&&mode.includes('f')?'Linked to '+scanLabel(p).toLowerCase():w.provider+' '+scanLabel(p).toLowerCase());
  $('external').href=$('visit').href=p.href;
  one('#external span').textContent=scanLabel(p);
  $('highlight').hidden=true;
  if(media&&!shown('f'))return;
  if(!media&&!images[p.seq]){missing();return}
  $('canvas').hidden=$('zoom').hidden=false;
  $('missing').hidden=true;
  $('scan').alt=w.title+', '+p.label+', '+scanLabel(p);
  if(media)media.show(p,zoom,missing);else $('scan').src=images[p.seq];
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
    (volume&&w.counts.discourse?'<label><input type="checkbox" id="showRoles" '+(showRoles?'checked':'')+'>Show argument roles in Latin</label>':'')+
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
    prefixes=$('details').checked;lined=$('lineOpt').checked;showRoles=!!$('showRoles')?.checked;
    reconcileVisibility();draw();
  };
  $('done').onclick=close;
}
$('display').onclick=readingSettings;
$('lines').onclick=()=>{lined=!lined;draw();reveal(selected)};
// Resolve ranges against the same reading that the search function receives.
function linkTitle(link){
  if(link.entity)return 'Look up in the index';
  const page=pageOf(link.target);
  return page?'Compare with '+folio(page).toLowerCase():'Compare passages';
}
function rich(b){
  const active=found===b.id&&hitLang==='la';
  const ranges=active?results?.results.find(r=>r.id===b.id)?.ranges||[]:[];
  return CalovRender.rich(b,{lined,italic,links,ranges,hitOffset,linkTitle:readerEdition?linkTitle:reviewLabel});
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
  const b=byId(sourceID);
  if(links&&b.englishLinks?.length){
    const refs=new Map(b.links.map(r=>[r.id,r]));
    const cuts=new Set([0,t.text.length,...ranges.flat()]);
    for(const ref of b.englishLinks){cuts.add(ref.start);cuts.add(ref.end)}
    const bounds=[...cuts].sort((a,b)=>a-b);
    let html='';
    for(let i=0;i+1<bounds.length;i++){
      const start=bounds[i],end=bounds[i+1];
      const ref=b.englishLinks.find(r=>r.start<=start&&start<r.end);
      if(ref&&ref.start===start){
        const link=refs.get(ref.id);
        html+='<button class="xref" data-ref="'+esc(ref.id)+'" aria-haspopup="dialog" title="'+esc(readerEdition?linkTitle(link):link.note)+'">';
      }
      const hit=ranges.find(([a,z])=>a<=start&&start<z);
      const text=esc(t.text.slice(start,end));
      html+=hit?'<mark'+(hit[0]===hitOffset?' class="current-hit"':'')+'>'+text+'</mark>':text;
      if(ref&&ref.end===end)html+='</button>';
    }
    return html;
  }
  if(!w.review3&&links&&!ranges.length&&w.volume===3&&page.aiTranscription){
    let html='',cursor=0;
    for(const ref of byId(sourceID).links||[]){
      const number=String(ref.page);
      if(!/^[0-9]+$/.test(number))return esc(t.text);
      const match=new RegExp('(?<!\\d)'+number+'(?!\\d)').exec(t.text.slice(cursor));
      if(!match)return esc(t.text);
      const pos=cursor+match.index;
      html+=esc(t.text.slice(cursor,pos))+'<button class="xref" data-ref="'+esc(ref.id)+'" title="'+esc(ref.note)+'">'+number+'</button>';
      cursor=pos+number.length;
    }
    return html+esc(t.text.slice(cursor));
  }
  let html='',cursor=0;
  for(const [start,end] of ranges){
    html+=esc(t.text.slice(cursor,start))+'<mark'+(start===hitOffset?' class="current-hit"':'')+'>'+esc(t.text.slice(start,end))+'</mark>';
    cursor=end;
  }
  return (html+esc(t.text.slice(cursor))).replace(/[\u0591-\u05f4]+(?: [\u0591-\u05f4]+)*/gu,'<bdi lang="he" dir="rtl">$&</bdi>')
    .replace(/[\u0370-\u03ff\u1f00-\u1fff]+(?: [\u0370-\u03ff\u1f00-\u1fff]+)*/gu,'<bdi lang="grc">$&</bdi>');
}
function reviewNotes(){
  if(readerEdition)return '';
  const items=[];
  for(const block of onPage(page)){
    for(const c of block.scriptureChecks||[]){
      items.push('<strong>'+esc(c.form)+'</strong> · '+esc(c.reason)+(c.proposal?' '+esc(c.proposal):''));
    }
    if(block.divisionReview)items.push('<strong>Word division</strong> · '+esc(block.divisionReview));
    if(block.locatorReview)items.push('<strong>Printed reference</strong> · '+esc(block.locatorReview));
  }
  if(!items.length)return '';
  return '<details class="editorNotes" lang="en"><summary>Editorial review · '+items.length+
    (items.length===1?' note':' notes')+'</summary><ul>'+items.map(t=>'<li>'+t+'</li>').join('')+
    '</ul><small>Check these proposals against the scan. The original readings are preserved.</small></details>';
}
function verificationNotice(){
  if(readerEdition)return '';
  if(page.suppliedCatchword)return '<aside class="turn" lang="en">One catchword was supplied by AI from the scan. Please verify it.</aside>';
  if(!page.aiTranscription)return '';
  return '<aside lang="en" class="turn"><strong>AI transcription · Human review required</strong><br>'+
    (page.part==='errata'?'Verify each correction against the scan and its destination. The body retains the original reading.':'Check the wording, numbers and links against the scan.')+'</aside>';
}
function drawEnglish(blocks,margin){
  if(!english)return;
  if(volume&&blocks.length&&!blocks.some(b=>translations.has(b.id))){
    const available=pages.filter(p=>p.hasEnglish ?? p.blocks.some(id=>translations.has(id)));
    $('translated').innerHTML='<div class="special pending"><h2>Latin only</h2><p>This page has no English translation.</p>'+
      '<button id="useLatin">Read in Latin</button> · <button id="enPages">Browse '+available.length+' pages in English</button></div>';
    $('useLatin').onclick=()=>showMode(mode.includes('f')?'tf':'t');
    $('enPages').onclick=()=>{listPages();$('pageType').value='en';$('pageType').onchange()};
    return;
  }
  let html=verificationNotice()+reviewNotes();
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
    if(!readerEdition&&t&&english.accepted&&english.accepted<translationCount)inner+='<small class="reviewState">'+esc(draft(t))+'</small>';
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
  const link=b.links?.find(r=>r.id===e.target.closest('[data-ref]')?.dataset.ref);
  if(link){compareReference(b,link);return}
  const n=e.target.dataset.margin;
  if(n){
    flash(byId(n).lines[0][2],b.seq);
    dialog('Printed marginal note','<p class="latin">'+esc(translations.get(n).text)+'</p><p lang="la">'+esc(byId(n).text)+'</p><button id="inline">Show notes in the text</button>');
    $('inline').onclick=()=>{notes=true;close();draw();reveal(n,'en');reveal(n)};
  }else if(e.target.dataset.tn){
    const t=translations.get(b.id);
    const credit=readerEdition?'':' · '+esc(t.id)+' · '+esc(translator(t))+' · '+esc(draft(t));
    dialog('Translator’s note','<p>'+esc(t.note)+'</p><p class="weak">'+esc(folio(page))+credit+'</p>'+noteButton());
    connectNotes();
  }
}
$('translated').onclick=pickEnglish;
$('translated').onkeydown=e=>{if(e.key==='Enter'&&e.target.matches('[data-en]')){e.preventDefault();pickEnglish(e)}};
const annotationReview=data.reviewedOnly?'accepted':'all';
const roleName=role=>role.charAt(0).toUpperCase()+role.slice(1).replaceAll('-',' ');
const roleGuide='Roles are inferred from Latin wording in the same passage. A question, objection or quotation may express someone else’s position.';
function roleButtons(b){
  const cues=CalovSearch.roleEvidence(b,annotationReview);
  if(!cues.length)return '';
  return '<div class="argument-tags" lang="en">'+
    [...new Set(cues.map(m=>m.role))].map(role=>{
      const proposed=!readerEdition&&cues.some(m=>m.role===role&&m.review==='candidate');
      return '<button aria-haspopup="dialog" data-role-for="'+esc(b.id)+'" data-discourse="'+esc(role)+'">'+
        esc(proposed?'Proposed '+role.replaceAll('-',' '):roleName(role))+'</button>';
    }).join('')+'</div>';
}
function headingControl(id,scope){
  const heading=scope&&scope!==id&&pageOf(scope);
  if(!heading)return '';
  return '<button class="from-heading" data-heading="'+esc(scope)+'">Read from heading · '+esc(folio(heading))+'</button>';
}
function inspectRole(b,role){
  const cues=CalovSearch.roleEvidence(b,annotationReview,role);
  if(!cues.length)return;
  dialog(roleName(role),'<p class="weak">'+esc(folio(pageOf(b.id)))+' · '+esc(b.id)+'</p><p>'+esc(roleGuide)+'</p>'+
    cues.map((m,i)=>'<button class="row result" data-cue="'+i+'"><small>'+(readerEdition?'':esc(reviewLabel(m))+' · ')+'Show in text</small>'+
      '<span lang="la">'+snippet(b,[m.start,m.end])+'</span></button>').join('')+
    '<div class="options"><button id="roleSearch" class="primary">Find this role in '+esc(w.volumeLabel)+'</button>'+
      headingControl(b.id,b.scope)+'</div>');
  $('roleSearch').onclick=()=>search('','all',true,true,'la',role);
  const from=one('[data-heading]');
  const show=(id,match)=>{
    returnAction=()=>inspectRole(b,role);
    $('return').lastChild.textContent='Role';
    visit(id,match);
  };
  if(from)from.onclick=()=>show(b.scope);
  all('[data-cue]').forEach(btn=>btn.onclick=()=>{
    const cue=cues[Number(btn.dataset.cue)];
    const hit={id:b.id,ranges:[[cue.start,cue.end]]};
    results={results:[hit]};
    show(b.id,hit);
  });
}
function draw(){
  $('lines').setAttribute('aria-pressed',String(lined));
  const blocks=onPage(page), margin=blocks.filter(b=>b.role==='note');
  let html=verificationNotice()+reviewNotes();
  if(!blocks.length)html='<h1 class="heading" lang="en">'+esc(page.label)+'</h1><div class="special" lang="en">'+esc(page.description||'No transcription is available for this page.')+'</div>';
  if(!volume&&page.part==='body'&&!blocks.some(b=>b.role==='chapter')){
    html+='<h1 class="heading" lang="'+esc(w.language)+'">'+esc(page.label)+'</h1>';
  }
  if(page.indexHeading)html+='<h1 class="heading">'+esc(page.indexHeading)+' <em lang="en">· continued</em></h1>';
  const divided=blocks.find(b=>b.preceding);
  if(divided)html+='<div class="turn" lang="en"><button data-turn="'+divided.preceding+'">← Page '+esc(bySeq(divided.preceding).printed||'· '+scanLabel(bySeq(divided.preceding)))+'</button> · The first letters here complete <em>'+esc(divided.joinedWord||w.display.joinParts.join(''))+'</em> on the preceding page.</div>';
  for(const b of blocks){
    if(!visibleBlock(b))continue;
    if(showRoles&&b.discourse?.length)html+=roleButtons(b);
    let tag='p', cls=b.role, inner=rich(b);
    if(cls==='chapter'){
      tag='h1';
      const i=b.text.indexOf('.');
      if(i>0&&b.id!==found&&!lined)inner='<span class="cap" data-line="0">'+esc(b.text.slice(0,i+1))+'</span><span data-line="1">'+esc(b.text.slice(i+1).trim())+'</span>';
    } else if(cls==='section')tag='h2';
    else if(['chapter-heading','section-heading','part-heading'].includes(cls)){cls='entry';tag='h2'}
    else if(cls==='note')cls='margin';
    if(!notes) for (const [j,n] of margin.entries()){
      if(n.target===b.id)inner+='<button class="fn" data-note="'+n.id+'" aria-label="Marginal note '+(j+1)+'">'+(j+1)+'</button>';
    }
    html+='<'+tag+' data-b="'+b.id+'" tabindex="0" class="'+cls+'">'+inner+'</'+tag+'>';
  }
  const split=blocks.find(b=>b.continuation);
  if(split)html+='<div class="turn" lang="en">The last word continues across the page break. <button data-turn="'+split.continuation[0]+'">See '+esc(split.continuation[1])+' on page '+esc(bySeq(split.continuation[0]).printed||'· '+scanLabel(bySeq(split.continuation[0])))+' →</button></div>';
  if(!readerEdition&&blocks.some(b=>!b.divisionReview&&b.role!=='fw'&&b.text.endsWith('¬')))html+='<div class="turn" lang="en">The last word continues beyond this selection.</div>';
  $('article').innerHTML=openingControl(blocks,html,'opening');
  drawEnglish(blocks,margin);
  for (const button of all('[data-turn]'))button.onclick=async()=>{
    const to=bySeq(button.dataset.turn);
    await go(to);
    if(page!==to)return;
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
function compareReference(b,ref){
    const target=ref.target;
    const isErratum=ref.kind==='erratum';
    dialog(isErratum?'Printed correction':ref.question?'Indexed question':'Printed index reference',
      '<p class="weak">'+(readerEdition?'':esc(reviewLabel(ref))+' · ')+esc(folio(pageOf(b.id)))+'</p>'+
      (ref.note?'<p>'+esc(ref.note)+'</p>':'')+
      (ref.reading?'<p>The transcription reads <em lang="'+esc(w.language)+'">'+esc(ref.reading)+'</em>.</p>':'')+
      '<button class="primary" id="compare">Compare '+esc(folio(pageOf(target)).toLowerCase())+' →</button>');
    $('compare').onclick=async()=>{
      returnAction=()=>{returnAction=null;visit(b.id)};
      $('return').lastChild.textContent=isErratum?'Errata':'Index';
      if(ref.reading&&volume&&!volume.complete){await gather(()=>compare());return}
      compare();
    };
    function compare(){
      if(ref.reading)prepareSearch();
      results=ref.reading?CalovSearch.query(searchable,{form:ref.reading,partial:true,caseSensitive:true}):null;
      visit(target,results?.results.find(r=>r.id===target));
    };
  }
function chooseText(el,e){
  const b=byId(el.dataset.b);
  selectBlock(b,clickedLine(b,e));
  const ref=b.links?.find(r=>r.id===e.target.closest('[data-ref]')?.dataset.ref);
  if(ref)compareReference(b,ref);
  else if(e.target.closest('[data-note]')){
    const n=byId(e.target.closest('[data-note]').dataset.note);
    flash(n.lines[0][2],n.seq);
    dialog('Printed marginal note','<p class="latin" lang="'+esc(w.language)+'">'+esc(n.text)+'</p><p class="weak">'+esc(folio(page))+' · '+esc(n.id)+'</p><button id="inline">Show notes in the text</button>');
    $('inline').onclick=()=>{notes=true;close();draw();reveal(n.id)};
  }
  else if(e.target.closest('[data-entity]'))entity(e.target.closest('[data-entity]').dataset.entity);
}
$('article').onclick=e=>{
  const role=e.target.closest('[data-discourse]');
  if(role){inspectRole(byId(role.dataset.roleFor),role.dataset.discourse);return}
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
let navigation=0;
async function go(p, target='', push=true, match=null){
  if(!p)return;
  const ticket=++navigation;
  close();
  if(volume&&!volume.ready(p)){
    $('app').setAttribute('aria-busy','true');
    try{await volume.ensure(p)}
    catch{
      if(ticket===navigation){
        dialog('Unable to load this page','<p>The page was unavailable. Check the connection or reopen this edition.</p><button id="retryPage">Retry</button>');
        $('retryPage').onclick=()=>go(p,target,push,match);
      }
      return;
    }finally{if(ticket===navigation)$('app').removeAttribute('aria-busy')}
    if(ticket!==navigation)return;
  }
  $('app').removeAttribute('aria-busy');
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
  $('jump').title=volume?'Find a printed page, scan or leaf · '+scanLabel(p):'Go to a page';
  $('location').textContent=w.volumeLabel+'  /  '+p.chapter;
  $('location').setAttribute('aria-label', 'Choose passage in '+p.chapter);
  $('prev').disabled=p===pages[0];$('next').disabled=p===pages.at(-1);
  const section=outline.findLast(item=>item.seq<=p.seq);
  for(const e of all('[data-page]')){
    if(Number(e.dataset.page)===section?.seq)e.setAttribute('aria-current','page');
    else e.removeAttribute('aria-current');
  }
  if(!pinned)setImage(p);
  if(match&&(byId(target)?.continuation||byId(target)?.columnEnd))lined=false;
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
  go(p||bySeq(w.opening),p&&p.id!==id?id:'',false);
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
    $('enInfo').querySelector('span').textContent=readerEdition?'Glossary':t?(t.status==='accepted'?'Reviewed':'AI draft'):'Status';
  }
  $('article').dataset.cite=citation(false);
  $('translated').dataset.cite=citation(true);
  $('app').classList.toggle('print-en',focusLang==='en'&&translations.has(selected));
}
function correctionStamp(){
  if(!readerEdition||!w.correctionVersion)return '';
  const version=String(w.correctionVersion);
  return ', corrections '+(/^[0-9a-f]{32,}$/i.test(version)?version.slice(0,16):version);
}
function citation(en=focusLang==='en'){
  const t=en&&translations.get(selected);
  const credit=t?(readerEdition?' AI translation by ':' English translation by ')+translator(t)+', v'+english.version+
    (readerEdition?'':' ('+draft(t)+')')+', '+t.id+'. ': ' ';
  return w.author+', '+w.title+', vol. '+w.volume+' ('+w.imprint+'), '+page.group+', '+page.chapter+
    (page.printed?', p. '+page.printed:', unnumbered')+'. Wisconsin Lutheran Seminary Library, '+(readerEdition?'digital edition ':volume?'review edition ':'pilot ')+w.edition+correctionStamp()+
    ', '+(selected||page.id)+'.'+credit+holdingLibrary+', '+w.shelfmark+', '+scanLabel(page).toLowerCase()+(page.scanStatus==='inferred'?' (inferred)':'')+'. '+page.href;
}
function cite(){
  const t=translations.get(selected);
  const en=t&&focusLang==='en';
  const b=en?t:byId(selected);
  dialog('Cite this passage','<p class="weak">Select a paragraph in either language to change the citation. '+
    (readerEdition?'The link in the citation points to the source scan.':'This review copy has no permanent public URL.')+'</p>'+
    (t?'<div class="options"><button id="citeLatin" aria-pressed="'+!en+'">Latin</button><button id="citeEn" aria-pressed="'+!!en+'">English</button></div>':'')+
    (b?'<blockquote lang="'+(en?'en':esc(w.language))+'">'+esc(b.text.slice(0,155))+(b.text.length>155?'…':'')+'</blockquote>':'')+
    '<textarea rows="7" readonly id="citation" aria-label="Citation">'+esc(citation())+'</textarea>'+
    '<div class="options"><button class="primary" id="copy">Copy citation</button><button id="csl">CSL-JSON</button><button id="print">Print page</button></div>'+
    '<p class="weak">'+(readerEdition?'Passage reference in this volume':'Local reference in this file')+'</p><input id="ref" type="text" readonly aria-label="Local passage reference" value="#'+esc(selected)+'">');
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
    language:en?'en':w.language,translator:en?[{literal:translator(t)}]:undefined,
    author:[w.authorName],issued:{'date-parts':[[w.year]]},volume:w.volume,page:page.printed||undefined,
    URL:page.href,archive:holdingLibrary,archive_location:w.shelfmark,edition:(en?english.version:w.edition)+correctionStamp(),note:citation()}],null,2),'application/json');
  $('print').onclick=()=>{close();window.print()};
}
$('cite').onclick=cite;
function noteButton(){
  return volume?'<button id="browseNotes">Browse translator’s notes</button>':'';
}
function connectNotes(){
  if($('browseNotes'))$('browseNotes').onclick=()=>browseNotes();
}
function browseNotes(query='',limit=30,restore=0){
  if(!volume.complete)return gather(()=>browseNotes(query,limit,restore));
  const rows=w.translations.filter(t=>t.note);
  dialog('Translator’s notes',
    '<input id="noteQuery" type="search" maxlength="160" aria-label="Search translator’s notes" placeholder="Search notes, page, leaf or passage ID…" dir="auto">'+
    '<p class="weak">These notes record translation choices and uncertain readings. Select a note to compare the passage with the transcription.</p>'+
    '<p id="noteCount" role="status"></p><div id="noteList"></div><button id="moreNotes">Show more</button>');
  const norm=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
  const input=$('noteQuery'),list=$('noteList'),more=$('moreNotes');
  input.value=query;
  function render(){
    const needle=norm(input.value);
    const hits=needle?rows.filter(t=>norm([t.note,folio(bySeq(t.seq)),'leaf '+t.seq,t.id].join(' ')).includes(needle)):rows;
    list.innerHTML=hits.slice(0,limit).map(t=>
      '<button class="row result" data-note-target="'+esc(t.ids[0])+'"><small>'+
      esc(folio(bySeq(t.seq)))+' · Leaf '+t.seq+' · '+esc(t.ids[0])+'</small>'+esc(t.note)+'</button>').join('');
    $('noteCount').textContent=hits.length?Math.min(hits.length,limit)+' of '+hits.length+' notes':'No matching notes.';
    more.hidden=hits.length<=limit;
  }
  input.oninput=()=>{limit=30;render()};
  more.onclick=()=>{limit+=30;render()};
  list.onclick=e=>{
    const id=e.target.closest('[data-note-target]')?.dataset.noteTarget;
    if(!id)return;
    const pos=$('modal').scrollTop, value=input.value;
    returnAction=()=>browseNotes(value,limit,pos);
    $('return').lastChild.textContent='Notes';
    results=null;
    if(!phone()&&(!shown('t')||!shown('e')))showMode('te');
    visit(id,{language:'en',id,offset:0});
  };
  render();
  input.focus({preventScroll:true});
  $('modal').scrollTop=restore;
}
function translationInfo(){
  if(!english)return '';
  if(readerEdition)return '<p>This AI translation by '+esc(english.agent)+' follows the Latin transcription. The Latin remains the reference text, especially where the wording is uncertain.</p>'+
    '<p>Select a paragraph to compare the two languages. Superscript numbers open printed marginal notes. A dagger (†) opens a translator’s note.</p>'+noteButton();
  return '<p>English '+esc(english.version)+' · '+esc(english.agent)+' · '+esc(english.date)+'</p>'+
    '<p>AI translated the Latin reading text. '+
    (volume?english.translated+' of '+english.total+' source blocks have drafts. ':'')+english.accepted+' blocks have received editorial approval. '+
    (data.reviewedOnly?'This build shows only accepted blocks.':'Unreviewed blocks are drafts.')+'</p>'+
    '<p>Select a paragraph to compare languages. Numbers open printed marginal notes. A dagger (†) opens a translator’s note. The Latin is the reference text.</p>'+noteButton();
}
function glossary(){
  const list=english.glossary;
  const terms=w.readingTerms?'<h3>'+esc(w.volumeLabel)+' · Reading terms</h3><dl>'+w.readingTerms.map(x=>
    '<dt><button data-term="'+esc(x.id)+'"><i lang="la">'+esc(x.term)+'</i> · '+esc(x.english)+'</button></dt><dd>'+esc(x.note)+'</dd>').join('')+'</dl>':'';
  dialog(readerEdition?'English translation and glossary':'English translation',translationInfo()+terms+(list?'<h3>'+(readerEdition?'Glossary':'Working glossary · '+esc(list.version))+'</h3><dl>'+
    list.terms.map(x=>'<dt><i>'+esc(x.term)+'</i> · '+esc(x.english)+'</dt><dd>'+esc(x.note)+'</dd>').join('')+'</dl>':''));
  for(const btn of all('[data-term]'))btn.onclick=()=>go(pageOf(btn.dataset.term),btn.dataset.term);
  connectNotes();
}
$('enInfo').onclick=glossary;
function transcriptionNote(){
  const sections=[];
  for(const p of pages){
    if(!p.aiTranscription)continue;
    const previous=sections.at(-1);
    if(previous?.last===p.seq-1)previous.last=p.seq;
    else sections.push({first:p.seq,last:p.seq});
  }
  const ranges=sections.map(({first,last})=>first===last?'leaf '+first:'leaves '+first+'–'+last);
  const catchwords=pages.filter(p=>p.suppliedCatchword).map(p=>'leaf '+p.seq);
  return (ranges.length?' AI transcribed '+ranges.join(', ')+' from the scans. Line positions on these leaves are approximate.':'')+
    (catchwords.length?' AI supplied the catchword on '+catchwords.join(', ')+' from the scan.':'');
}
function sourceAndImages(){
  const shelf='<a href="'+esc(sourcePurl)+'" target="_blank" rel="noopener noreferrer">'+esc(w.shelfmark)+'</a>';
  const heading='<h3>Source and images</h3>';
  if(w.provider!=='Göttingen')return heading+'<p>'+esc(w.imageCredit)+' Shelfmark '+shelf+'</p>';
  const base='https://gdz.sub.uni-goettingen.de/de/id/PPN';
  const resolver='https://resolver.sub.uni-goettingen.de/purl?PPN';
  // GDZ binds V and VI together. The two openings are printed pages 1 and 413.
  const volumes=[
    ['I','787615269'],['II','787619213'],['III','787620203'],['IV','787621595'],
    ['V','787622354',37],['VI','787622354',449],['VII','787622982'],['VIII','787624144'],
    ['IX','787624446'],['X','787625140'],['XI','787625523'],['XII','787626023']
  ];
  const links=volumes.map(([roman,ppn,page])=>{
    const view=page?'?tify='+encodeURIComponent(JSON.stringify({pages:[page],view:'toc'})):'';
    const href=page?base+ppn+view:resolver+ppn;
    return '<a href="'+href+'" target="_blank" rel="noopener noreferrer">Volume '+roman+'</a>';
  });
  return heading+
    '<p class="image-credit">Provided by: Göttingen State and University Library</p>'+
    '<p>Holding library · SUB Göttingen<br>Shelfmark · '+shelf+'<br>'+
    '<a class="source-purl" href="'+esc(sourcePurl)+'" target="_blank" rel="noopener noreferrer">'+esc(sourcePurl)+'</a></p>'+
    '<p>SUB Göttingen confirmed that Calov’s work is in the public domain and that its scans may be reused. The general notice included with the scans covers collections with different terms.</p>'+
    '<p>The <a href="https://creativecommons.org/publicdomain/mark/1.0/" target="_blank" rel="noopener noreferrer">Creative Commons Public Domain Mark 1.0</a> applies to the scans. WLS prepared the transcription, English translation and annotations separately.</p>'+
    '<nav class="gdz-volumes" aria-label="Digitized volumes at Göttingen">'+
      '<a href="'+resolver+'787615226" target="_blank" rel="noopener noreferrer">Complete set at Göttingen ↗</a>'+
      '<div>'+links.join('')+'</div>'+
      '<p class="weak">Volumes V and VI share <a href="'+resolver+'787622354" target="_blank" rel="noopener noreferrer">8 TH TH I, 476/39:5-6</a>. Their links open at the start of each volume.</p>'+
    '</nav>';
}
function readerOverview(src,downloads){
  return '<p class="latin"><em>'+esc(w.title)+'</em></p>'+
    '<p>'+esc(w.author)+' · '+esc(w.volumeLabel)+'<br>'+esc(w.imprint)+'</p>'+
    '<div class="options"><button id="guide" class="primary">Reader guide</button><button id="terms">English glossary</button><button id="jumps">Browse pages</button></div>'+
    '<h3>Latin text</h3><p>Wisconsin Lutheran Seminary Library coordinated the transcription with help from Transkribus.'+
      esc(transcriptionNote())+'</p>'+
    '<p>Continuous reading joins words split across lines. Select Lines to see the original divisions. Marginal note positions are approximate. An asterisk indicates an inferred scan number.</p>'+
    '<h3>English translation</h3>'+translationInfo()+
    '<h3>Using the indexes</h3><p>Follow a printed page reference in either language to compare the passages. The number in the index can differ from the page where the question appears.</p>'+
    '<p>The searchable index uses AI and pattern matching to connect names, concepts and Scripture references. Coverage is selective and identifications can be uncertain. A mention alone does not establish Calov’s position.</p>'+
    (w.counts.discourse?'<p>'+esc(roleGuide)+'</p>':'')+
    sourceAndImages()+
    (src?'<details id="noticePanel"><summary>'+provider+' source notice</summary><img id="notice" alt="Source information and original conditions of use"></details>':'')+
    '<h3>Downloads</h3><p>Reading data includes the Latin, English and references for this volume as displayed, in JSON format.</p>'+
    (w.correctionVersion?'<p class="weak">Digital edition '+esc(w.edition+correctionStamp())+'</p>':'')+
    (downloads.length?'<p>The base TEI files contain the original transcription and translation. They exclude later reading corrections.</p>':'')+
    '<div class="options"><button id="allData">Reading data</button>'+
      downloads.map(([id,label])=>'<button id="'+id+'Download">'+label+'</button>').join('')+'</div>';
}
function volumeAbout(){
  const count=n=>Number(n).toLocaleString('en-US');
  const src=media.noticeSrc(), c=w.counts;
  const review=w.sourceReview??(w.volume===1?'The pilot PAGE XML files differ from the historic METS checksums.':'');
  const downloads=readerEdition&&!w.includeTei?[]:[
    ['master',readerEdition?'Base Latin TEI':'Latin TEI','source.xml'],
    ['englishXML',readerEdition?'Base English TEI':'English TEI','translation.en.xml']
  ];
  dialog('About this edition',readerEdition?readerOverview(src,downloads):
    '<p class="latin"><em>'+esc(w.title)+'</em></p><p>'+esc(w.author)+' · '+esc(w.imprint)+'<br>'+esc(w.volumeLabel)+' · Private review '+esc(w.edition)+' · Reader '+esc(w.reader)+'</p>'+
    '<p>'+esc(w.coverage)+'</p>'+
    (w.review3?'<h3>Review 3</h3><p>Follow a printed reference in either language to compare its proposed destination. Use Index to find names, concepts and Scripture shared with other volumes. Open editorial notes on individual pages to inspect uncertain readings.</p>':'')+
    '<div class="options"><button id="guide" class="primary">Reader guide</button><button id="terms">English glossary</button><button id="jumps">Browse pages</button></div>'+
    '<h3>Text and editorial responsibility</h3><p>Wisconsin Lutheran Seminary Library coordinated the human transcription with assistance from Transkribus. '+(w.volume===3?'AI supplied the index on leaves 1276–1289 and the empty catchword on leaf 978 from the images. Check these readings and the approximate index line positions. ':w.supplement?'The original transcription ends on leaf 677. The rest of the indexes and the errata are unverified AI readings from the scans. Line positions in this supplement are approximate. ':'')+'The text follows the transcribed witness. A separate AI review for possible transcription errors and editorial approval of changes are still to come.</p>'+
    '<p>The edition preserves '+count(c.lines)+(w.supplement?' lines and line segments in ':' transcribed lines in ')+count(c.passages)+' blocks. It joins words in continuous reading and keeps line locations for comparison. '+w.uncertain+' possible joins remain unresolved. Marginal note positions '+(w.volume===1?'outside the pilot ':'')+'are inferred. '+(pages.length-c.textPages)+' positions have no transcribed lines. Some leaves may be blank.</p>'+
    '<p>Asterisks mark inferred '+provider+' scan numbers. The printed numbering is preserved, including discrepancies. '+esc(review)+' Editorial collation, witness checks and individual credits remain in progress.</p>'+
    '<h3>English translation</h3>'+translationInfo()+
    '<h3>Names, terms and references</h3><p>AI-assisted editorial work and automated matching against a curated vocabulary and citation patterns proposed '+count(c.mentions)+' occurrences, '+count(c.topics)+' subject assignments and '+count(c.links)+' printed references. The '+count(c.authorities)+' index entries include unresolved headings. All proposals require review. A match does not establish Calov’s position.</p>'+
    (c.discourse?'<h3>Structure of the argument</h3><p>'+count(c.discourse)+' Latin cues suggest the roles of passages in the argument. '+esc(roleGuide)+' Related concepts in the index are proposed connections. They may differ or stand in opposition.</p>'+
      (c.phrases?'<p>'+count(c.phrases)+' longer phrases include words that already have a link. Search for the phrase in the Index to inspect the full wording.</p>':''):'')+
    sourceAndImages()+
    (src?'<details id="noticePanel"><summary>'+provider+' source notice</summary><img id="notice" alt="Source information and original conditions of use"></details>':'')+
    '<h3>Reading data</h3><p>Generated from TEI XML. '+(w.offline?'This offline reader uses local files.':'The review site loads text and scans on demand.')+' Following an external link contacts the named provider.</p>'+
    '<div class="options">'+downloads.map(([id,label])=>'<button id="'+id+'Download">'+label+'</button>').join('')+
    '<button id="allData">Reading data</button></div><p class="weak">Revision '+esc(w.revision.slice(0,16))+' · <a href="'+esc(w.handbook)+'" target="_blank" rel="noopener">Editorial handbook ↗</a></p>');
  if(src)$('noticePanel').ontoggle=()=>{if($('noticePanel').open)$('notice').src=src};
  $('terms').onclick=glossary;
  connectNotes();
  $('jumps').onclick=listPages;
  $('guide').onclick=()=>dialog('Reader guide','<p>Select the page number to find a printed page, a scan, a leaf or a chapter. The arrows turn one leaf at a time.</p>'+
    '<p>Use View to choose a comparison. Move panes with the arrows beside their titles or under View → Pane order. On narrow screens the panes stack vertically. This browser remembers the order when storage is available. Reset layout restores the defaults.</p>'+
    (w.offline?'<p>Choose View → Latin and facsimile, then Scans to connect this volume’s folder of original JPEGs. Files stay on this device.'+(w.volume===3&&pages.slice(1275,1289).every(p=>images[p.seq])?' All 14 index images are included.':w.supplement&&pages.slice(677,720).every(p=>images[p.seq])?' All images for leaves 678–720 are included.':images[w.opening]?' The sample images work without the folder.':'')+'</p>':'')+
    '<p>Select Latin text to highlight the corresponding line. Numbered buttons reveal marginal notes. Choose Lines to display original divisions. Aa controls spacing, italics, links and page furniture. Use Cite for the selected passage.</p>'+
    '<p>Use / for volume search. Search Latin or the available English separately. Page furniture is excluded. Browser Find works on the visible text. The index accepts original spellings, English labels and Scripture references. Use Escape to close a dialog.</p>'+
    (c.discourse?'<p>In Search, choose an argument role with the search field empty to browse passages. Enter a word or phrase to narrow the results. English results use the role of the corresponding Latin passage. Choose Aa to show roles above the Latin. Select one to inspect the evidence. In the Index, open a concept to explore related concepts and filter its discussions by role.</p>':''));
  for(const [id,,filename] of downloads)$(id+'Download').onclick=async()=>{
    if(!w.offline){const a=document.createElement('a');a.href=w.base+filename;a.download=filename;a.click();return}
    try{save(filename,await volume.xml(id),'application/xml')}catch{toast('Could not open this XML file.')}
  };
  function download(){
    if(!volume.complete)return gather(download);
    close();
    save(fileBase+'-reading-data.json',JSON.stringify(data),'application/json');
  }
  $('allData').onclick=download;
}
function about(){
  if(volume)return volumeAbout();
  const notice=images[w.sourceNotice.sequence];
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
    sourceAndImages()+
    (notice?'<p>Keep the source notice with this review copy.</p><details><summary>'+provider+'’s original notice</summary><img id="notice" alt="'+provider+' source information and original conditions of use"></details>':'<p>The text build contains no page images.</p>')+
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
const englishCorpus={passages:[]};
let argumentRoles=[];
let corpusReady=false;
function prepareSearch(){
  if(corpusReady)return;
  searchable.passages=passages.filter(b=>b.role!=='fw');
  englishCorpus.passages=searchable.passages.filter(b=>translations.has(b.id)).map(b=>{
    const t=translations.get(b.id);
    return {id:b.id,seq:b.seq,volume:b.volume,part:b.part,text:t.text,translationId:t.id,status:t.status,latin:b};
  });
  if(volume){
    const roles=new Set();
    for(const b of searchable.passages)if(b.discourse){
      for(const m of CalovSearch.roleEvidence(b,annotationReview))roles.add(m.role);
    }
    argumentRoles=[...roles].sort();
  }
  corpusReady=true;
}
function roleSelector(){
  if(!argumentRoles.length)return '';
  return '<select id="argument" aria-label="Argument role" aria-describedby="roleGuide"><option value="">Any argument role</option>'+
    argumentRoles.map(role=>'<option value="'+esc(role)+'">'+esc(roleName(role))+'</option>').join('')+'</select>';
}
function roleSummary(cues,marked){
  if(!cues?.length)return '';
  const label=!readerEdition&&cues.some(m=>m.review==='candidate')?'Proposed '+cues[0].role.replaceAll('-',' '):roleName(cues[0].role);
  const items=[...new Set(cues.filter(m=>m.start!==marked?.[0]||m.end!==marked?.[1]).map(m=>m.evidence))];
  if(!items.length)return '<small class="role-cue">'+esc(label)+'</small>';
  return '<small class="role-cue">'+esc(label)+' · <span lang="la">'+esc(items.slice(0,3).join(' · '))+'</span>'+
    (items.length>3?' …':'')+'</small>';
}
async function gather(next,onlyIndex=false){
  dialog('Preparing '+(onlyIndex?'the index':w.volumeLabel),'<p id="loadingData" role="status">Loading '+(onlyIndex?'the index':'the complete reading text and index')+'…</p>');
  const marker=$('loadingData');
  try{await (onlyIndex?volume.index():volume.all())}
  catch{
    if($('modal').open&&marker.isConnected){
      dialog('Reading data unavailable','<p>Some files could not be loaded. No partial results are shown. Check your connection or reopen the edition.</p><button id="retryFind">Retry</button>');
      $('retryFind').onclick=()=>gather(next,onlyIndex);
    }
    return;
  }
  if($('modal').open&&marker.isConnected)next();
}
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
  const lookup=en?id=>translations.get(id):byId;
  results=CalovSearch.query(corpus,q);
  const byPassage=(q.concept&&q.mode!=='mentions')||(q.discourse&&!q.form&&!q.concept&&!q.entity);
  const unit=byPassage?'passage':'match';
  const countLabel=results.hits+' '+unit+(results.hits===1?'':unit==='match'?'es':'s')+' in '+w.volumeLabel+
    (volume?(en?' · Available English only':''):' sample');
  $('hits').innerHTML=(argumentRoles.length?'<p class="weak" id="roleGuide"'+(q.discourse?'':' hidden')+'>'+esc(roleGuide)+'</p>':'')+
    '<p class="weak" role="status">'+esc(countLabel)+
    (results.hits?' · <button id="export">Export</button>':'')+'</p><div id="hitRows"></div><button id="moreHits" hidden>Show more</button>';
  const rows=$('hitRows'),more=$('moreHits');
  let ri=0,i=0;
  function append(){
    let html='';
    const before=rows.childElementCount;
    for(let n=0;n<50&&ri<results.results.length;n++){
      const r=results.results[ri],b=byId(r.id),p=bySeq(b.seq);
      const spans=byPassage||!r.ranges.length?[r.ranges[0]]:r.ranges;
      const range=spans[i],t=lookup(r.id);
      if(r.discourse)html+='<div class="role-result">';
      html+='<button class="row result" data-hit="'+esc(b.id)+'" data-offset="'+(range?.[0]||0)+'"><small>'+
        esc(folio(p)+(en?(readerEdition?' · English':' · English · '+t.status):'')+' · '+p.label+' · '+b.part+(spans.length>1?' · '+(i+1)+' of '+spans.length:''))+'</small>'+
        '<span lang="'+(en?'en':'la')+'">'+snippet(t,range)+'</span>'+roleSummary(r.discourse,en?null:range)+'</button>';
      if(r.discourse)html+=headingControl(b.id,r.scope)+'</div>';
      if(++i>=spans.length){i=0;ri++}
    }
    rows.insertAdjacentHTML('beforeend',html);
    more.hidden=ri>=results.results.length;
    if(before)rows.querySelectorAll('[data-hit]')[before]?.focus();
  }
  more.onclick=append;append();
  rows.onclick=e=>{
    const btn=e.target.closest('[data-hit],[data-heading]');
    if(!btn)return;
    returnAction=back;
    $('return').lastChild.textContent='Results';
    if(btn.dataset.heading){visit(btn.dataset.heading);return}
    const hit=results.results.find(r=>r.id===btn.dataset.hit);
    visit(hit.id,{...hit,language:en?'en':'la',offset:Number(btn.dataset.offset)});
  };
  if($('export'))$('export').onclick=()=>{
    const items=results.results.map(r=>{
      const b=byId(r.id),t=lookup(r.id);
      return {...r,page:bySeq(b.seq),text:t.text,translationId:en?t.id:undefined,status:t.status,
        translator:en?translator(t):undefined,latin:en&&r.discourse?b.text:undefined,
        heading:r.scope?byId(r.scope)?.text:undefined};
    });
    save(fileBase+'-search.json',JSON.stringify({label,snapshot:w.snapshot,revision:w.revision,correctionVersion:w.correctionVersion||undefined,language:en?'en':'la',
      translationVersion:en?english.version:undefined,query:q,annotationRun:run?.id,reviewedOnly:data.reviewedOnly,
      coverage:coverage+' Search covers only this volume.',hits:results.hits,unit,
      offsets:'Half-open UTF-16 offsets. Match ranges refer to text. Argument cues always refer to Latin.',
      roleGuide:q.discourse?roleGuide:undefined,items},null,2),'application/json');
  };
}
function search(initial='',part='all',partial=true,fold=true,language=shown('e')&&focusLang==='en'?'en':'la',discourse=''){
  if(volume&&!volume.complete)return gather(()=>search(initial,part,partial,fold,language,discourse));
  prepareSearch();
  dialog('Search the text','<input type="search" id="term" placeholder="Find a word or phrase…" aria-label="Search the selected text" dir="auto" maxlength="180">'+
    '<div class="options"><select aria-label="Search language" id="language"><option value="la">Latin</option>'+
    (english?'<option value="en">English</option>':'')+'</select><select id="scope" aria-label="Search in"><option value="all">All sections</option><option value="body">Body text</option><option value="margin">Margins</option><option value="index">Indexes</option><option value="front">Front matter</option><option value="errata">Errata</option></select>'+
    roleSelector()+'<label><input type="checkbox" id="whole">Whole words</label><label><input type="checkbox" id="fold">Fold variants</label></div>'+
    '<div id="hits"></div>');
  $('language').value=language;$('term').value=initial;$('scope').value=part;$('whole').checked=!partial;$('fold').checked=fold;
  if($('argument'))$('argument').value=discourse;
  function run(){
    const val=$('term').value.trim(), scope=$('scope').value, sub=!$('whole').checked, norm=$('fold').checked;
    const lang=$('language').value,role=$('argument')?.value;
    if(!val&&!role){
      $('hits').innerHTML=(argumentRoles.length?'<p id="roleGuide" class="weak">Choose an argument role to browse passages, or combine a role with a word or phrase. Roles use Latin evidence in both languages.</p>':'')+
        '<p class="weak">'+esc(coverage)+' Variant matching ignores accents and expands common ligatures. For linked names and subjects, open the Index.</p><div class="options">'+
        examples(lang).map(t=>'<button data-example>'+esc(t)+'</button>').join('')+'</div>';
      all('[data-example]').forEach(btn=>btn.onclick=()=>{$('term').value=btn.textContent;run()});
    }else{
      const q={form:val,part:scope,partial:sub,fold:norm,language:lang};
      if(role)Object.assign(q,{discourse:role,review:annotationReview});
      listResults(q,[val,role&&roleName(role)].filter(Boolean).join(' · '),()=>search(val,scope,sub,norm,lang,role));
    }
  }
  let pending;
  const input=$('term');
  const refresh=()=>{clearTimeout(pending);pending=null;if(input.isConnected)run()};
  for(const id of ['whole','fold','scope','language'])$(id).onchange=refresh;
  if($('argument'))$('argument').onchange=refresh;
  input.oninput=()=>{
    if(!volume)return refresh();
    clearTimeout(pending);$('hits').textContent='Searching…';pending=setTimeout(refresh,180);
  };
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){if(pending)refresh();one('[data-hit]')?.click()}};
  run();$('term').focus();
}
function examples(lang){
  if(lang!=='en')return w.exampleSearches||[];
  const terms=w.englishSearches??(w.volume===1?['practical habit','predestination','knowledge of salvation','archetypal']:
    ['knowledge of God','divine','attributes','names','God']);
  return terms.filter(term=>englishCorpus.passages.some(p=>p.text.toLowerCase().includes(term.toLowerCase()))).slice(0,4);
}
let filterIndex;
let indexQuery='',indexType='';
function index(){
  if(volume&&!volume.indexed)return gather(index,true);
  const active=authorities.filter(a=>!a.withheld);
  filterIndex??=CalovSearch.createIndex(active);
  const indexKinds=[...new Set(active.map(a=>a.kind))].sort();
  const printed=pages.find(p=>p.part==='index');
  dialog(volume?'Index of '+w.volumeLabel:'Index of selected passages',
    '<input id="indexQuery" type="search" aria-label="Search index" placeholder="Search names, terms or references…" dir="auto" maxlength="180">'+
    '<div class="options"><select id="category" aria-label="Filter index by type"><option value="">All types</option>'+
    indexKinds.map(k=>'<option>'+esc(k)+'</option>').join('')+'</select>'+
    '<button id="resetIndex">Reset</button>'+(printed?'<button id="printed">Open '+esc(printed.label)+' →</button>':'')+'</div>'+
    '<p class="weak">'+(readerEdition?'Find names, concepts and Scripture references. Identifications can be uncertain.':data.reviewedOnly?'Only editor-accepted records are included.':'Proposed identifications for review.')+' Coverage is selective.</p>'+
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
        (matchedForm?'<small><bdi>'+esc(matchedForm)+'</bdi></small>':'')+'</span><small>'+esc(a.kind)+(a.crossVolume?.length?' · Across volumes':'')+'</small></button>'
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
function parallelEntries(a){
  if(!a.crossVolume?.length)return '';
  const links=a.crossVolume.map(x=>{
    const at=x.printed?'p. '+x.printed:'leaf '+x.seq;
    const label=esc(x.label)+' · '+esc(at);
    const total=esc(x.count)+(x.count===1?' passage':' passages');
    return (w.offline?'<span>':'<a href="'+esc(x.href)+'">')+label+
      '<small>'+total+(w.offline?'':' · Open example →')+'</small>'+(w.offline?'</span>':'</a>');
  });
  return '<section class="parallels"><h3>Across the Systema</h3><div>'+links.join('')+
    '</div><p>'+(readerEdition?'Each entry gives one example of a possible match.':'Proposed matches in other volumes. Each reference identifies one example.')+'</p></section>';
}
function entity(code,mode='either',discourse='',previous=null){
  if(volume&&!volume.complete)return gather(()=>entity(code,mode,discourse,previous));
  prepareSearch();
  const a=authorities.find(a=>a.id===code);
  if(!a)return;
  // These are editorial associations. Never broaden a concept query to its peers.
  const related=!data.reviewedOnly&&a.related?.length?authorities.filter(item=>
    item.kind==='Concept'&&item.id!==a.id&&a.related.includes(item.id)
  ).sort((x,y)=>x.label.localeCompare(y.label,'en')):[];
  const metadata=readerEdition?'':' · '+esc(reviewLabel(a))+'<br>'+esc(a.run||run.id)+' / '+esc(a.id);
  dialog(a.preferredLabel||a.label,'<p class="weak">'+esc(a.kind)+metadata+'</p>'+(a.info?'<p>'+esc(a.info)+'</p>':'')+parallelEntries(a)+
    (related.length?'<details class="relations"><summary>Related concepts ('+related.length+')</summary>'+
      '<p class="weak">Related concepts can include contrasts. Each concept has its own results.</p><div class="options">'+
      related.map(item=>'<button data-related="'+esc(item.id)+'">'+esc(item.label)+'</button>').join('')+'</div></details>':'')+
    '<div class="options"><button id="allIndex">← Index</button>'+
    (previous?'<button id="priorConcept">← '+esc(previous.label)+'</button>':'')+
    (a.kind==='Concept'?'<select id="kind" aria-label="Concept search mode"><option value="either">All linked passages</option><option value="mentions">Mentions</option><option value="discussion">All discussions</option><option value="main-treatment">Main treatments</option><option value="reference">Passing references</option></select>':'')+
    roleSelector()+'</div><div id="hits"></div>');
  $('allIndex').onclick=index;
  if(previous)$('priorConcept').onclick=()=>entity(previous.code,previous.mode,previous.discourse);
  if($('kind'))$('kind').value=mode;
  if($('argument'))$('argument').value=discourse;
  function filter(){
    mode=$('kind')?.value||'either';
    discourse=$('argument')?.value||'';
    const q=a.kind==='Concept'?{concept:code,mode}:{entity:code};
    if(mode==='main-treatment'||mode==='reference'){q.mode='discussion';q.role=mode}
    if(discourse)q.discourse=discourse;
    listResults({...q,review:annotationReview},a.label,()=>entity(code,mode,discourse,previous));
  }
  if($('kind'))$('kind').onchange=filter;
  if($('argument'))$('argument').onchange=filter;
  all('[data-related]').forEach(btn=>btn.onclick=()=>entity(btn.dataset.related,'either','',{code,label:a.label,mode,discourse}));
  filter();
  (one('.relations summary')||$('allIndex')).focus({preventScroll:true});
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
  if(stacked()!==$('panes').classList.contains('stacked'))renderOrderControls();
  scale(zoom,false);
});
$('app').hidden=false;
$('fallback').hidden=true;
contents(!small());
showMode(defaultMode());
loadAddress();
}
if(typeof CalovVolume==='undefined')startReader(JSON.parse(document.getElementById('records').textContent));
else CalovVolume.start(startReader);
