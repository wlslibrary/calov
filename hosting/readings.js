/* Shared by the private Worker and the offline deployment builder. */
async function compileReadings(source, volumes, loadPart, previous=null) {
  if(!source||source.format!==1||Object.keys(source).length!==2||!Array.isArray(source.changes)||
      source.changes.length>300||new TextEncoder().encode(JSON.stringify(source)).length>900000)
    throw Error('Expected a format 1 corrections file with at most 300 changes and 900,000 bytes.');
  const version=await readingDigest(JSON.stringify(source)),seen=new Set(),parts=new Map();
  const bases=Object.fromEntries(volumes.map(v=>[v.volume,v.revision]));
  const unchanged=new Map();
  if(previous&&JSON.stringify(previous.bases)===JSON.stringify(bases)){
    previous.source.changes.forEach((c,i)=>unchanged.set(JSON.stringify(c),previous.compiled[i]));
  }
  const compiled=[];
  for(const c of source.changes){
    const v=volumes.find(x=>x.volume===c?.volume);
    if(!v||!Number.isSafeInteger(c.leaf)||c.leaf<1||c.leaf>v.leaves||seen.has(c.passage))
      throw Error('Check for duplicate passages, missing volumes or invalid leaves.');
    seen.add(c.passage);
    const old=unchanged.get(JSON.stringify(c));
    if(old){compiled.push(old);continue}
    const path=v.base+'part-'+Math.floor((c.leaf-1)/v.chunkSize)+'.json';
    if(!parts.has(path)){
      if(previous&&parts.size>=15)throw Error('Publish a smaller batch spanning at most 15 new sections, or run the full build.');
      parts.set(path,await loadPart(path));
    }
    const packet=parts.get(path);
    if(packet.revision!==v.revision)throw Error('Different reading edition. Rebuild from the approved base.');
    const block=packet.items.find(b=>b.id===c.passage);
    const translation=packet.translations.find(t=>t.ids[0]===c.passage);
    compiled.push({...CalovCorrections.apply(block,translation,c),baseLatin:c.baseLatin,baseEnglish:c.baseEnglish});
  }
  return {version,source,bases,compiled};
}
async function readingDigest(text) {
  const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(h),b=>b.toString(16).padStart(2,'0')).join('');
}
if(typeof module!=='undefined')module.exports=compileReadings;
