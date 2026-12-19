/* A single edition can run from the protected origin or from a local file.
   Static parts share a content revision. Never count a missing part as zero. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const {esc}=CalovRender;
  async function inflate(id){
    const text=$(id).textContent;
    const bytes=Uint8Array.from(atob(text),c=>c.charCodeAt(0));
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(stream).text();
  }
  // Pin one published revision for the whole tab, including lazy-loaded pages.
  const corrections=new Map();
  function applyReadings(items,translations){
    if(!corrections.size)return;
    for(let i=0;i<items.length;i++){
      const item=items[i],entry=corrections.get(item.id);
      if(!entry)continue;
      const t=translations.findIndex(row=>row.ids[0]===item.id);
      if(t<0||entry.block.seq!==item.seq||entry.translation.ids[0]!==item.id||
         entry.baseLatin!==item.text||entry.baseEnglish!==translations[t].text)
        throw Error('This reading belongs to a different source edition.');
      items[i]=entry.block;
      translations[t]=entry.translation;
    }
  }
  async function start(launch){
    try{
      const packed=$('records').dataset.packed;
      const data=JSON.parse(packed?await inflate('records'):$('records').textContent);
      const w=data.work;
      if(w.audience==='reader'&&!w.offline){
        const res=await fetch('/edition.json',{credentials:'same-origin',cache:'no-store'});
        if(!res.ok)throw Error('Published readings unavailable');
        const edition=await res.json();
        if(edition.bases[String(w.volume)]!==w.revision)throw Error('Reload the reading edition.');
        for(const row of edition.compiled)if(row.block.volume===w.volume)corrections.set(row.block.id,row);
        if(corrections.size){
          w.correctionVersion=edition.version.slice(0,12);
          applyReadings(data.passages,w.translations);
        }
      }
      launch(data);
    }catch(error){
      console.error(error);
      $('fallback').hidden=false;
      $('fallback').insertAdjacentHTML('afterbegin','<p>Could not open the reading data. Open the saved file in a current browser with JavaScript and gzip support.</p>');
    }
  }
  function create(data){
    const {work:w,passages,authorities}=data;
    const table=new Map(),destinations=new Map(),groups=new Map(),loading=new Map();
    const pageMap=new Map(w.pages.map(p=>[p.seq,p]));
    for(const p of w.pages){
      destinations.set(p.id,p);
      for(const id of p.blocks)destinations.set(id,p);
      groups.set(p.seq,[]);
    }
    function add(b){
      if(table.has(b.id)||destinations.get(b.id)?.seq!==b.seq)throw Error('Passage mismatch '+b.id);
      table.set(b.id,b);
      groups.get(b.seq).push(b);
    }
    passages.forEach(add);
    // Each requested section carries its aligned draft. Validate the whole pair
    // before exposing either text. An omitted translation is a failed download.
    const translations=new Map();
    function acceptDraft(items,rows) {
      const ids=new Set(items.map(b=>b.id)), checked=new Map(), counts=new Map();
      if(!Array.isArray(rows))throw Error('Missing English section');
      for(const t of rows){
        const id=t.ids?.[0];
        if(t.ids?.length!==1||!ids.has(id)||t.seq!==destinations.get(id)?.seq||
           checked.has(id)||!t.text?.trim()||!['draft','accepted'].includes(t.status))
          throw Error('Invalid English alignment');
        checked.set(id,t);
        counts.set(t.seq,(counts.get(t.seq)||0)+1);
      }
      for(const n of new Set(items.map(b=>b.seq))){
        if(pageMap.get(n).englishCount!==(counts.get(n)||0))throw Error('Incomplete English section');
      }
      for(const [id,t] of checked)translations.set(id,t);
    }
    acceptDraft(passages,w.translations);
    let complete=w.offline, indexed=w.offline;
    const chunk=n=>Math.floor((n-1)/w.chunkSize);
    function request(part,accept){
      if(!loading.has(part)){
        const task=fetch(w.base+part+'.json',{credentials:'same-origin'}).then(async response=>{
          if(!response.ok)throw Error('Unavailable '+part);
          const packet=await response.json();
          if(packet.revision!==w.revision)throw Error('Edition changed. Reload the reader.');
          if(packet.translations)applyReadings(packet.items,packet.translations);
          accept(packet.items,packet.translations);
        }).catch(error=>{loading.delete(part);throw error});
        loading.set(part,task);
      }
      return loading.get(part);
    }
    function load(k){
      return request('part-'+k,(items,rows)=>{
        const ids=w.pages.filter(p=>chunk(p.seq)===k).flatMap(p=>p.blocks);
        if(items.length!==ids.length||items.some((b,i)=>b.id!==ids[i]||destinations.get(b.id)?.seq!==b.seq))
          throw Error('Invalid reading order');
        acceptDraft(items,rows);
        for(const b of items)if(!table.has(b.id)){add(b);passages.push(b)}
      });
    }
    function index(){
      if(indexed)return Promise.resolve();
      return request('authorities',items=>{
        if(items.length!==w.counts.authorities)throw Error('Incomplete index');
        for(const a of items)authorities.push(a);
        indexed=true;
      });
    }
    let active;
    async function all(){
      if(complete)return;
      if(!active)active=(async()=>{
        const jobs=Array.from(new Set(w.pages.filter(p=>p.blocks.length).map(p=>chunk(p.seq))));
        await Promise.all(Array.from({length:5},async()=>{
          while(jobs.length)await load(jobs.shift());
        }).concat(index()));
        if(table.size!==w.counts.passages)throw Error('Incomplete volume');
        if(translations.size!==w.english.translated)throw Error('Incomplete English volume');
        passages.length=0;
        for(const p of w.pages)passages.push(...groups.get(p.seq));
        w.translations=passages.map(b=>translations.get(b.id)).filter(Boolean);
        complete=true;
      })().finally(()=>{active=null});
      return active;
    }
    return {
      translations,byId:id=>table.get(id),bySeq:n=>pageMap.get(Number(n)),pageOf:id=>destinations.get(id),
      onPage:p=>groups.get(p.seq),ready:p=>groups.get(p.seq).length===p.blocks.length,
      ensure:p=>groups.get(p.seq).length===p.blocks.length?Promise.resolve():load(chunk(p.seq)),all,index,get complete(){return complete},get indexed(){return indexed},
      xml:async id=>w.offline?inflate(id):null
    };
  }
  function chooser(w,dialog,go,current){
    const norm=t=>t.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
    const captions=p=>p.scan==null?'Provider notice':'Scan '+p.scan;
    const sample=w.pages.find(p=>p.seq===w.opening&&p.scan!=null)||w.pages.find(p=>p.scan!=null);
    const scan='scan '+sample.scan;
    dialog('Go to a page',
      '<input type="search" id="pageQuery" maxlength="120" aria-label="Find page" placeholder="Page number, '+esc(scan)+' or chapter…">'+
      '<div class="options"><select id="pageType" aria-label="Browse section"><option value="">All sections</option>'+
      [['toc','Contents'],['front','Front matter'],['body','Main text'],['index','Printed indexes'],['errata','Errata'],['en',w.audience==='reader'?'With English translation':'With English drafts']].map(([k,label])=>'<option value="'+k+'">'+label+'</option>').join('')+
      '</select><button id="currentPage">Current page</button></div>'+
      '<p class="weak">Use the printed number, “'+esc(scan)+'” for '+esc(w.provider)+' or “leaf '+esc(sample.seq)+'” for the export sequence. Inferred numbers are marked.</p>'+
      '<div role="status" id="pageCount"></div><div id="pageRows"></div><button id="morePages">Show more</button>');
    const input=$('pageQuery'),scope=$('pageType'),rows=$('pageRows'),more=$('morePages');
    let entries,n;
    function append(){
      const part=entries.slice(n,n+40);
      rows.insertAdjacentHTML('beforeend',part.map(p=>{
        const detail=p.printed?'Page '+p.printed+' · ':'';
        const alt=p.expectedPrinted&&p.expectedPrinted!==p.printed?' · expected '+p.expectedPrinted:'';
        return '<button class="row" data-jump="'+p.seq+'"'+(p===current?' aria-current="page"':'')+'><span>'+
          esc(p.label)+'<small>'+esc(p.group+' · Leaf '+p.seq+alt)+'</small></span><small>'+esc(detail+captions(p))+
          (p.scanStatus==='inferred'?'*':'')+'</small></button>';
      }).join(''));
      n+=part.length;more.hidden=n>=entries.length;
      $('pageCount').textContent=!n?'No matching pages.':(more.hidden?'':n+' of ')+entries.length+(entries.length===1?' page':' pages');
    }
    function filter(){
      const q=norm(input.value), section=scope.value;
      const num=q.match(/^(?:(scan|leaf|p(?:age)?\.?)\s*)?0*(\d+)$/);
      entries=w.pages.filter(p=>{
        if(section==='en'?!p.hasEnglish:
           section==='toc'?!p.toc:section&&p.part!==section)return false;
        if(!q)return true;
        if(num){
          const k=Number(num[2]);
          return num[1]==='scan'?p.scan===k:num[1]==='leaf'?p.seq===k:
            [p.printed,p.expectedPrinted].some(v=>v!=null&&Number(v)===k);
        }
        return norm([p.label,p.group,p.chapter,p.printed].join(' ')).includes(q);
      });
      n=0;rows.replaceChildren();append();
    }
    input.oninput=scope.onchange=filter;
    input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)rows.firstElementChild?.click()};
    rows.onclick=e=>{
      const btn=e.target.closest('[data-jump]');
      if(btn)go(w.pages.find(p=>p.seq===Number(btn.dataset.jump)));
    };
    more.onclick=()=>{const i=n;append();rows.children[i]?.focus()};
    $('currentPage').onclick=()=>{scope.value='';input.value='leaf '+current.seq;filter();input.focus()};
    filter();input.focus();
  }
  globalThis.CalovVolume=Object.freeze({start,create,chooser});
})();
