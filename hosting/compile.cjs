/* Run via publisher/reader_release.py. Node 22 or newer. */
const fs=require('node:fs'),path=require('node:path');
require('../reader/corrections.js');
const compile=require('./readings.js');
const root=path.resolve(process.argv[2]),read=name=>JSON.parse(fs.readFileSync(path.join(root,name),'utf8'));
const catalog=read('internal/catalog.json');
const volumes=read('release.json').volumes.map(v=>{
  const {base,chunkSize}=catalog.find(row=>v.volume===row.volume);
  return {...v,base,chunkSize};
});
const file=path.resolve(__dirname,'../editions/calov-systema/corrections.json');
if(fs.statSync(file).size>900000)throw Error('Split the text edition before release.');
const source=JSON.parse(fs.readFileSync(file,'utf8'));
compile(source,volumes,p=>{
  const vol=volumes.find(v=>p.startsWith(v.base));
  return read('v'+String(vol.volume).padStart(2,'0')+'/site/'+p.slice(vol.base.indexOf('data/')));
}).then(doc=>{
  fs.writeFileSync(path.join(root,'internal/edition.json'),JSON.stringify(doc));
  console.log('Verified',doc.compiled.length,'published readings',doc.version);
}).catch(err=>{console.error(err);process.exitCode=1});
