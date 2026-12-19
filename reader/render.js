/* Latin reading and line view share the UTF-16 offsets in passage.text.
   Keep one interactive element per occurrence, even inside a search hit. */
(() => {
  'use strict';
  const esc = v => String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const reviewLabel = item => item.review==='accepted'?'Editor accepted':'Proposed · awaiting review';

  function rich(b,{lined=false,italic=false,links=true,ranges=[],hitOffset=0,linkTitle=reviewLabel}={}){
    const limit=lined&&(b.continuation||b.columnEnd)?(b.lineEnd??b.originalText.length):b.text.length;
    const annotations=links?[...b.mentions,...(b.links||[])]:[];
    const cuts=new Set([0,limit]), breaks=new Map();
    for(const [a,z] of [...ranges,...b.styles]){cuts.add(a);cuts.add(z)}
    for(const a of annotations){cuts.add(a.start);cuts.add(a.end)}
    for(const [start,,,joined] of b.lines){
      if(start&&(lined||(b.role==='index-column'&&!joined))){
        cuts.add(start);
        breaks.set(start,joined?'¬<br>':'<br>');
      }
    }
    const bounds=[...cuts].filter(n=>n<=limit).sort((a,z)=>a-z);
    // TEI styles can end and restart at each printed line, including mid-word.
    const runs=[];
    for(let i=0;i<bounds.length-1;i++){
      const start=bounds[i],end=bounds[i+1];
      const style=b.styles.find(([a,z])=>a<=start&&start<z)||[];
      const lang=style.find(f=>String(f).startsWith('lang:'))?.slice(5);
      const em=italic&&style.includes('italic');
      const hit=ranges.find(([a,z])=>a<=start&&start<z);
      const link=annotations.find(a=>a.start<=start&&start<a.end);
      const last=runs.at(-1);
      if(last&&!breaks.has(start)&&last.em===em&&last.lang===lang&&last.hit===hit&&last.link===link){
        last.end=end;
      }else runs.push({start,end,lang,em,hit,link});
    }

    let html=lined&&(b.preceding||b.columnStart)?esc(b.startOfWord)+' ':'';
    for(const {start,end,lang,em,hit,link} of runs){
      html+=breaks.get(start)||'';
      if(link&&link.start===start){
        const attr=link.entity?'class="annot" data-entity="'+esc(link.entity)+'"':'class="xref" data-ref="'+esc(link.id)+'"';
        html+='<span '+attr+' role="button" tabindex="0" aria-haspopup="dialog" title="'+esc(linkTitle(link))+
          '" aria-label="'+esc(b.text.slice(start,link.end))+'">';
      }
      let piece=esc(b.text.slice(start,end));
      if(em)piece='<em>'+piece+'</em>';
      if(lang)piece='<bdi lang="'+esc(lang)+'">'+piece+'</bdi>';
      if(hit)piece='<mark'+(start===hitOffset?' class="current-hit"':'')+'>'+piece+'</mark>';
      html+='<span data-start="'+start+'"'+(lined?' class="line"':'')+'>'+piece+'</span>';
      if(link&&(link.end===end||end===limit))html+='</span>';
    }
    return html+(lined&&(b.continuation||b.columnEnd)?'¬':'');
  }

  globalThis.CalovRender=Object.freeze({rich,esc,reviewLabel});
})();
