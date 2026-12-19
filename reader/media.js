// One page at a time. The local reader never sends the chosen directory to a server.
(() => {
  'use strict';
  function create(work,images,refresh){
    const $=id=>document.getElementById(id);
    const offline=work.offline;
    const sheet=$('sheet'),missing=$('missing');
    const files=new Map();
    let active,noticeURL,feedbackTimer;

    const heading=missing.querySelector('h3'), explanation=missing.querySelector('p');
    heading.textContent=offline?'Connect local scans':'Scan unavailable';
    explanation.textContent=offline?
      'Choose the source folder containing this volume’s JPEGs. Files stay on this device.':
      'The reading copy could not be loaded. You can still read the transcription or open the source.';
    const feedback=document.createElement('div');
    feedback.id='scanFeedback';
    feedback.setAttribute('role','status');
    $('viewer').append(feedback);
    function announce(message){
      clearTimeout(feedbackTimer);
      feedback.textContent=message;
      feedbackTimer=setTimeout(()=>{feedback.textContent=''},4200);
    }
    function disconnect(){
      if(active?.objectURL)URL.revokeObjectURL(active.objectURL);
      active=null;
    }

    const filename=name=>typeof name==='string'&&/^[^/\\\x00-\x1f]+\.jpe?g$/i.test(name);
    if(offline){
      const allowed=new Set(work.pages.map(p=>p.filename).filter(filename));
      const input=document.createElement('input');
      input.type='file';
      input.accept='image/jpeg,.jpg,.jpeg';
      input.multiple=input.hidden=true;
      input.setAttribute('webkitdirectory','');
      const folder='webkitdirectory' in input;
      const choose=folder?'Choose scan folder':'Choose JPEGs';
      const button=document.createElement('button');
      button.type='button';
      button.id='scanFolder';
      button.textContent='Scans';
      button.title=choose+' · Local only';
      button.setAttribute('aria-label',choose);
      button.onclick=()=>input.click();
      const select=button.cloneNode();
      select.id='connectScans';
      select.textContent=choose;
      select.onclick=button.onclick;
      $('pin').before(button,input);
      $('visit').before(select);
      input.onchange=()=>{
        const selected=new Map();
        for(const file of input.files){
          if(!allowed.has(file.name)||!file.size)continue;
          // Do not guess between same-named leaves in different copies.
          selected.set(file.name,selected.has(file.name)?null:file);
        }
        input.value='';
        for(const [name,file] of selected)if(!file)selected.delete(name);
        if(!selected.size){
          announce('No unique matching JPEGs. Choose the folder for this volume.');
          return;
        }
        disconnect();
        if(noticeURL)URL.revokeObjectURL(noticeURL);
        noticeURL=null;
        files.clear();
        for(const [name,file] of selected)files.set(name,file);
        button.title=files.size+' of '+allowed.size+' local scans · '+choose;
        refresh();
        announce(files.size+' of '+allowed.size+' local scans connected for this session.');
      };
    }

    // Image delivery keys are independent of the Transkribus filename convention.
    const hosted=(n,variant)=>'/media/v'+String(work.volume).padStart(2,'0')+'/'+String(n).padStart(4,'0')+'/'+variant;
    function localPath(name){
      if(location.protocol!=='file:'||location.host||!filename(name)||!work.directory)return '';
      const parts=work.directory.split('/');
      if(parts.some(s=>!s||s==='.'||s==='..'||/[\\:]/.test(s)))return '';
      return '../'+[...parts,name].map(encodeURIComponent).join('/');
    }
    function noticeSrc(){
      const n=work.sourceNotice?.sequence;
      if(!n)return '';
      if(!offline)return hosted(n,'full.jpg');
      if(images[n])return images[n];
      const file=files.get(work.pages.find(p=>p.seq===n)?.filename);
      if(file&&!noticeURL)noticeURL=URL.createObjectURL(file);
      return noticeURL||'';
    }

    function attempt(state){
      const {page:p}=state,src=state.sources.shift();
      if(!src){
        sheet.removeAttribute('aria-busy');
        if(state.visible)announce('Only the reading copy is available at this zoom.');
        else{
          state.failed=true;
          state.onFailure();
        }
        return;
      }
      const next=new Image();
      next.alt=$('scan').alt;
      next.draggable=false;
      next.decoding='async';
      state.loading=true;
      const failed=()=>{
        if(state===active)attempt(state);
      };
      next.onerror=failed;
      next.onload=()=>{
        if(state!==active)return;
        const full=offline||src.endsWith('/full.jpg');
        // Guard line overlays against a misidentified scan or changed page geometry.
        if(full&&p.width&&p.height&&(next.naturalWidth!==p.width||next.naturalHeight!==p.height)){
          failed();
          return;
        }
        next.onload=next.onerror=null;
        next.id='scan';
        $('scan').replaceWith(next);
        sheet.removeAttribute('aria-busy');
        state.loading=false;
        state.visible=true;
        state.full=full;
        upgrade(state);
      };
      next.src=src;
    }
    function upgrade(state){
      if(!offline&&!state.loading&&!state.full&&state.wantFull&&state.sources.length)attempt(state);
    }
    function zoom(p,level){
      if(!active||active.page.seq!==p.seq)return;
      active.wantFull=level>100||sheet.clientWidth>960;
      upgrade(active);
    }
    function show(p,level,onFailure){
      if(active?.page.seq===p.seq&&!active.failed){
        zoom(p,level);
        return;
      }
      disconnect();
      feedback.textContent='';
      $('scan').hidden=true;
      sheet.setAttribute('aria-busy','true');
      const state=active={page:p,onFailure,sources:[],wantFull:level>100||sheet.clientWidth>960};
      if(offline){
        if(images[p.seq])state.sources.push(images[p.seq]);
        const file=files.get(p.filename);
        if(file){
          state.objectURL=URL.createObjectURL(file);
          state.sources.push(state.objectURL);
        }
        const path=localPath(p.filename);
        if(path)state.sources.push(path);
      }else{
        const variants=state.wantFull?['full.jpg','reading.webp']:['reading.webp','full.jpg'];
        state.sources=variants.map(v=>hosted(p.seq,v));
      }
      attempt(state);
    }
    return {show,zoom,noticeSrc};
  }
  globalThis.CalovMedia=Object.freeze({create});
})();
