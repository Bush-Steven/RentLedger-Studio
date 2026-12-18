const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=require('node:path').resolve(__dirname,'..');
const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
const window={fetch:async()=>{throw Error('Unexpected network request')}};
const context=vm.createContext({window,localStorage:storage(),sessionStorage:storage(),document:{addEventListener(){}},Response,URL,JSON,Date,Map,Set,Object,String,Error,structuredClone,crypto:require('node:crypto').webcrypto});
for(const file of ['demo-seed.js','agreement-terms.js','agreement.js','demo-api.js'])vm.runInContext(fs.readFileSync(root+'/pages/'+file,'utf8'),context);
window.RentLedgerAgreement=context.RentLedgerAgreement;
(async()=>{
 const call=async(path,method='GET',body)=>{const r=await window.fetch(path,{method,body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json()}};
 assert.equal((await call('/api/data')).status,401);
 assert.equal((await call('/api/login','POST',{email:'owner@rentledger.test',password:'LocalPreviewOwner2026!'})).status,200);
 const d=(await call('/api/data')).data;assert(d.units.length>0);d.settings.name='Demo Test';
 assert.equal((await call('/api/data','PUT',d)).status,200);
 assert.equal((await call('/api/data')).data.settings.name,'Demo Test');
 const lease=d.leases.find(l=>['Active','Pending'].includes(l.status));
 const terms=Object.fromEntries(['landlordName','landlordAddress','landlordContact','tenantServiceAddress','propertyAddress'].map(k=>[k,'Demo value']));
 const agreement=await call('/api/agreements','POST',{leaseId:lease.id,terms});
 assert.equal(agreement.status,201);
 assert(agreement.data.sections.some(([title,body])=>title==='Utilities and services'&&body.includes('electricity')));
 assert.equal((await call('/api/agreements?leaseId='+lease.id)).data.length,1);
 assert.equal((await call('/api/agreements/'+agreement.data.id+'/signed','POST',{signedDate:new Date().toISOString().slice(0,10),confirmSignedCopy:true})).status,200);
 assert.equal((await call('/api/logout','POST',{})).status,200);
 assert.equal((await call('/api/data')).status,401);
 for(const f of ['index.html','pages/workspace.html']){
  const html=fs.readFileSync(root+'/'+f,'utf8');
  for(const match of html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)){
   const target=require('node:path').resolve(root,require('node:path').dirname(f),match[1]);
   assert(fs.existsSync(target),'Missing '+target);
  }
 }
 console.log('Pages demo authentication, storage and asset checks passed');
})().catch(e=>{console.error(e);process.exitCode=1});
