// Rebuild RentLedger.html from the server version and its example dataset.
const fs=require('fs');
const path=require('path');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const server=read('server.js');
const validation=server.slice(server.indexOf('const collections='),server.indexOf('http.createServer'));
const seed=JSON.parse(read('example-data.json'));seed.demo=true;
const json=JSON.stringify(seed).replace(/</g,String.fromCharCode(92)+'u003c');
let app=read('app.js');
const start=app.indexOf('async function load()'),end=app.indexOf('function navigate(');
if(start<0||end<0)throw Error('Cannot locate storage adapter');
const adapter=validation+'\nconst INITIAL='+json+';\n'+
 `const storageKey='rentledger.workspace.v1';
 async function load(){
  const raw=localStorage.getItem(storageKey);
  data=raw?JSON.parse(raw):structuredClone(INITIAL);
  if(!raw)localStorage.setItem(storageKey,JSON.stringify(data));
  render();
 }
 async function save(next){
  const current=JSON.parse(localStorage.getItem(storageKey)||'null');
  if(!current||current.revision!==next.revision)throw Error('Records changed in another tab. Reload this page before saving.');
  validate(next);
  next.audit=next.resetHistory&&collections.every(k=>next[k].length===0)?[]:next.restoreHistory&&Array.isArray(next.audit)?next.audit:buildAudit(current,next);
  delete next.resetHistory;delete next.restoreHistory;next.revision=current.revision+1;
  localStorage.setItem(storageKey,JSON.stringify(next));data=next;render();
 }`;
app=app.slice(0,start)+adapter+'\n'+app.slice(end);
let html=read('index.html').replace('<link rel="stylesheet" href="/style.css">',()=>'<style>'+read('style.css')+'</style>');
const photo='data:image/jpeg;base64,'+fs.readFileSync(path.join(__dirname,'hero.jpg')).toString('base64');
const studio=read('studio.css').split('url("hero.jpg")').join('url("'+photo+'")');
html=html.replace('<link rel="stylesheet" href="/studio.css">',()=>'<style>'+studio+'</style>');
html=html.replace('<script src="/app.js"></script>',()=>'<script>'+app.replace(/<\/script/gi,'<\\/script')+'</script>');
fs.writeFileSync(path.join(__dirname,'..','RentLedger-Studio.html'),html);
console.log('Created RentLedger-Studio.html');
