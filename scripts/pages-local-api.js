// Browser-local storage for the static workspace. It has no authentication boundary.
const LocalWorkspace=(()=>{
 const dbName='rentledger-local-v1:'+new URL('.',location.href).pathname;
 const opening=new Promise((resolve,reject)=>{
  const request=indexedDB.open(dbName,1);
  request.onupgradeneeded=()=>request.result.createObjectStore('workspace');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(Error('Browser storage could not be opened.'));
  request.onblocked=()=>reject(Error('Close other RentLedger tabs and try again.'));
 });
 const empty=()=>({data:{revision:0,settings:{name:'My Apartments',currency:'KES'},units:[],tenants:[],leases:[],payments:[],expenses:[],maintenance:[],audit:[]},agreements:[],notices:[]});
 async function transaction(write,fn){
  const db=await opening;
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('workspace',write?'readwrite':'readonly'),store=tx.objectStore('workspace');
   let result,failure;
   const read=store.get('state');
   read.onsuccess=()=>{
    try{const state=read.result||empty();result=fn(state);if(write)store.put(state,'state')}
    catch(err){failure=err;tx.abort()}
   };
   tx.oncomplete=()=>resolve(result);
   tx.onabort=()=>reject(failure||Error('Browser storage is unavailable or full. Export a backup and check available space.'));
   tx.onerror=()=>{};
  });
 }
 const actor={id:'local-workspace',name:'Local workspace',role:'admin'};
 function scan(s){
  const now=new Date(),day=now.toISOString().slice(0,10),month=day.slice(0,7);
  const add=(id,kind,message)=>{if(!s.notices.some(n=>n.id===id))s.notices.unshift({id,kind,message,time:now.toISOString(),read:false})};
  for(const l of s.data.leases.filter(x=>x.status==='Active')){
   const days=Math.round((Date.parse(l.end)-Date.parse(day))/86400000);
   const name=s.data.units.find(u=>u.id===l.unitId)?.name||'';
   if(days>=0&&days<=30)add('expiry:'+l.id+':'+l.end,'lease','Lease for unit '+name+' ends on '+l.end+'.');
   const paid=s.data.payments.filter(p=>p.leaseId===l.id&&(!p.kind||p.kind==='Rent')&&(p.period||p.date.slice(0,7))===month).reduce((n,p)=>n+p.amount,0);
   if(day.slice(8)>='05'&&l.start.slice(0,7)<=month&&l.end.slice(0,7)>=month&&paid<RentLedgerBilling.monthlyCharge(l,month))
    add('due:'+l.id+':'+month,'overdue','Rent remains due for unit '+name+' for '+month+'.');
  }
  for(const m of s.data.maintenance.filter(x=>x.priority==='High'&&x.status!=='Resolved'))add('urgent:'+m.id,'maintenance','A high-priority maintenance request is open.');
 }
 async function request(path,options={}){
  const url=new URL(path,location.origin),method=options.method||'GET',body=options.body||{};
  if(url.pathname==='/api/capabilities')return {agreementLinks:false,agreementFiles:true};
  if(url.pathname==='/api/data'&&method==='GET')return transaction(false,s=>s.data);
  if(url.pathname==='/api/data'&&method==='PUT')return transaction(true,s=>{
   const old=s.data,next=structuredClone(body);
   if(next.revision!==old.revision)throw Error('Workspace changed in another tab. Reload before saving.');
   RentLedgerDomain.validate(next);
   const previous=new Map(old.leases.map(l=>[l.id,l]));
   const ids=new Set(next.leases.map(l=>l.id));
   if(!next.restoreHistory&&old.leases.some(l=>l.status!=='Pending'&&!ids.has(l.id)))throw Error('Active and ended leases must be retained.');
   next.leases=next.leases.map(l=>{
    const prior=previous.get(l.id);
    if(!prior)return {...l,billingPolicy:next.restoreHistory?(l.billingPolicy||'full-month-v1'):RentLedgerBilling.PRORATED};
    const copy={...l};if(prior.billingPolicy)copy.billingPolicy=prior.billingPolicy;else delete copy.billingPolicy;
    if(prior.status!=='Pending'&&['unitId','tenantId','start','rent','deposit'].some(k=>copy[k]!==prior[k]))throw Error('Active lease financial terms cannot be changed.');
    if(prior.status!=='Pending'&&copy.status==='Pending'||prior.status==='Ended'&&(copy.status!=='Ended'||copy.end!==prior.end))throw Error('This lease cannot return to an earlier state.');
    return copy;
   });
   if(!next.restoreHistory){
    const ids=new Set(old.tenants.map(t=>t.id));
    for(const t of next.tenants)if(!ids.has(t.id)&&['phone','address','emergencyName','emergencyPhone'].some(k=>!String(t[k]||'').trim()))
     throw Error('New tenants require phone, address and emergency contact details.');
   }
   const changes=RentLedgerDomain.buildAudit({...old,audit:[]},next).map(c=>({...c,actor:actor.name,actorId:actor.id}));
   next.revision=old.revision+1;next.audit=[...changes,...old.audit].slice(0,500);delete next.restoreHistory;delete next.resetHistory;
   s.data=next;
   for(const c of changes)if(c.action==='Created'&&['payments','maintenance'].includes(c.collection))
    s.notices.unshift({id:crypto.randomUUID(),kind:c.collection==='payments'?'payment':'maintenance',message:c.collection==='payments'?'A payment was recorded.':'A maintenance request was added.',time:c.time,read:false});
   return s.data;
  });
  if(url.pathname==='/api/notifications'&&method==='GET')return transaction(true,s=>{scan(s);return s.notices.slice(0,500)});
  if(url.pathname==='/api/notifications/read'&&method==='POST')return transaction(true,s=>{s.notices=s.notices.map(n=>body.id==='all'||n.id===body.id?{...n,read:true}:n);return {ok:true}});
  if(url.pathname==='/api/agreements'&&method==='GET')return transaction(false,s=>s.agreements.filter(a=>!url.searchParams.get('leaseId')||a.leaseId===url.searchParams.get('leaseId')).map(({id,leaseId,createdAt,tenantName,unitName,signedDate})=>({id,leaseId,createdAt,tenantName,unitName,signedDate})));
  if(url.pathname==='/api/agreements'&&method==='POST')return transaction(true,s=>{
   const a=RentLedgerAgreement.createAgreement(s.data,body.leaseId,body.terms,actor);s.agreements.unshift(a);return a;
  });
  const match=url.pathname.match(/^\/api\/agreements\/([a-f0-9-]{36})(\/signed)?$/);
  if(match)return transaction(!!match[2],s=>{
   const a=s.agreements.find(x=>x.id===match[1]);if(!a)throw Error('Agreement not found.');
   if(!match[2]&&method==='GET')return a;
   if(match[2]&&method==='POST'){
    const date=body.signedDate,today=new Date().toISOString().slice(0,10);
    if(!body.confirmSignedCopy||typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date<a.createdAt.slice(0,10)||date>today||a.signedDate)throw Error('Enter a valid signing date and confirm the signed copy.');
    a.signedDate=date;return a;
   }
   throw Error('Unsupported agreement action.');
  });
  throw Error('This action requires the hosted RentLedger server.');
 }
 async function backup(){return transaction(false,s=>({format:'rentledger-local-v1',state:s}))}
 async function restore(payload){
  if(payload?.format!=='rentledger-local-v1'||!payload.state?.data||!Array.isArray(payload.state.data.audit)||!Number.isInteger(payload.state.data.revision)||!Array.isArray(payload.state.agreements)||!Array.isArray(payload.state.notices))throw Error('Choose a complete RentLedger local backup.');
  RentLedgerDomain.validate(payload.state.data);
  if(payload.state.agreements.some(a=>!a||typeof a.id!=='string'||!Array.isArray(a.sections)||!Array.isArray(a.signatories)))throw Error('Invalid agreement backup.');
  return transaction(true,s=>{const revision=s.data.revision+1;Object.assign(s,structuredClone(payload.state));s.data.revision=revision;return s.data});
 }
 function previous(){
  try{const raw=localStorage.getItem('rentledger.pages.demo.data.v1');if(!raw)return null;
   const d=JSON.parse(raw);delete d.demo;delete d.notices;
   return {format:'rentledger-local-v1',state:{data:d,agreements:JSON.parse(localStorage.getItem('rentledger.pages.demo.agreements.v1')||'[]'),notices:[]}};
  }catch{return null}
 }
 return {request,backup,restore,previous};
})();
