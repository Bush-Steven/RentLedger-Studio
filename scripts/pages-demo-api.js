// Browser-only GitHub Pages demonstration. This is not authentication.
(() => {
 const dataKey='rentledger.pages.demo.data.v1',sessionKey='rentledger.pages.demo.session.v1',agreementsKey='rentledger.pages.demo.agreements.v1';
 const accounts={
  admin:{id:'demo-owner',name:'Demo Owner',email:'owner@rentledger.test',role:'admin',password:'LocalPreviewOwner2026!'},
  manager:{id:'demo-manager',name:'Demo Manager',email:'manager@rentledger.test',role:'manager',password:'LocalPreviewManager2026!'}
 };
 const respond=(status,value)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
 const user=()=>accounts[sessionStorage.getItem(sessionKey)]||null;
 const publicUser=u=>({id:u.id,name:u.name,email:u.email,role:u.role,enabled:true});
 function load(){
  const raw=localStorage.getItem(dataKey);
  return raw?JSON.parse(raw):{...structuredClone(window.RENTLEDGER_DEMO_SEED),audit:[],notices:[]};
 }
 const original=window.fetch.bind(window);
 window.fetch=async(input,options={})=>{
  if(typeof input!=='string'||!input.startsWith('/api/'))return original(input,options);
  try{
   const method=options.method||'GET',body=options.body?JSON.parse(options.body):{};
   if(input==='/api/login'&&method==='POST'){
    const role=Object.keys(accounts).find(k=>accounts[k].email===String(body.email).trim().toLowerCase()&&accounts[k].password===body.password);
    if(!role)return respond(401,{error:'Choose a demo account to sign in.'});
    sessionStorage.setItem(sessionKey,role);
    return respond(200,{user:publicUser(accounts[role]),csrf:'demo-only'});
   }
   const u=user();
   if(!u)return respond(401,{error:'Sign in required'});
   if(input==='/api/session'&&method==='GET')return respond(200,{user:publicUser(u),csrf:'demo-only'});
   if(input==='/api/logout'&&method==='POST'){sessionStorage.removeItem(sessionKey);return respond(200,{ok:true})}
   if(input==='/api/activity'&&method==='POST')return respond(200,{ok:true});
   if(input==='/api/capabilities'&&method==='GET')return respond(200,{agreementLinks:false});
   const d=load();
   if(input.startsWith('/api/agreements')){
    const url=new URL(input,'https://demo.invalid'),path=url.pathname;
    const items=JSON.parse(localStorage.getItem(agreementsKey)||'[]');
    if(path==='/api/agreements'&&method==='GET'){
     const leaseId=url.searchParams.get('leaseId');
     return respond(200,items.filter(a=>!leaseId||a.leaseId===leaseId).map(({id,leaseId,createdAt,tenantName,unitName,signedDate})=>({id,leaseId,createdAt,tenantName,unitName,signedDate})));
    }
    if(path==='/api/agreements'&&method==='POST'){
     try{
      const a=window.RentLedgerAgreement.createAgreement(d,body.leaseId,body.terms,u);
      items.unshift(a);localStorage.setItem(agreementsKey,JSON.stringify(items));return respond(201,a);
     }catch(err){return respond(err.status||400,{error:err.message})}
    }
    const match=path.match(/^\/api\/agreements\/([a-f0-9-]{36})(\/signed)?$/);
    const a=match&&items.find(x=>x.id===match[1]);
    if(!a)return respond(404,{error:'Agreement not found'});
    if(!match[2]&&method==='GET')return respond(200,a);
    if(match[2]&&method==='POST'){
     const date=body.signedDate,today=new Date().toISOString().slice(0,10);
     if(body.confirmSignedCopy!==true||typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date<a.createdAt.slice(0,10)||date>today)
      return respond(400,{error:'Confirm the signed copy and enter a valid signing date.'});
     if(a.signedDate)return respond(409,{error:'A signed copy has already been recorded'});
     a.signedDate=date;a.signedAt=new Date().toISOString();localStorage.setItem(agreementsKey,JSON.stringify(items));return respond(200,a);
    }
    return respond(404,{error:'Not found'});
   }
   if(input==='/api/data'&&method==='GET'){const {notices,...view}=d;return respond(200,view)}
   if(input==='/api/data'&&method==='PUT'){
    if(body.revision!==d.revision)return respond(409,{error:'Records changed. Reload the page.'});
    if(u.role!=='admin'&&JSON.stringify(body.settings)!==JSON.stringify(d.settings))return respond(403,{error:'Owner access required'});
    const collections=['units','tenants','leases','payments','expenses','maintenance'];
    const changes=[];
    for(const k of collections){
     const before=new Map(d[k].map(x=>[x.id,x])),after=new Map((body[k]||[]).map(x=>[x.id,x]));
     for(const id of new Set([...before.keys(),...after.keys()])){
      const a=before.get(id)||null,b=after.get(id)||null;
      if(JSON.stringify(a)!==JSON.stringify(b))changes.push({time:new Date().toISOString(),actor:u.name,collection:k,recordId:id,action:!a?'Created':!b?'Deleted':'Updated',before:k==='tenants'?null:a,after:k==='tenants'?null:b});
     }
    }
    const notices=[...(d.notices||[])];
    for(const c of changes)if(c.action==='Created'&&['payments','maintenance'].includes(c.collection))
     notices.unshift({id:crypto.randomUUID(),kind:c.collection==='payments'?'payment':'maintenance',message:c.collection==='payments'?'A demo payment was recorded.':'A demo maintenance request was added.',time:c.time,read:false});
    const next={...body,revision:d.revision+1,audit:[...changes,...(d.audit||[])].slice(0,500),notices};
    delete next.resetHistory;delete next.restoreHistory;
    localStorage.setItem(dataKey,JSON.stringify(next));
    const {notices:ignored,...view}=next;return respond(200,view);
   }
   if(input==='/api/notifications'&&method==='GET')return respond(200,d.notices||[]);
   if(input==='/api/notifications/read'&&method==='POST'){
    d.notices=(d.notices||[]).map(n=>body.id==='all'||body.id===n.id?{...n,read:true}:n);
    localStorage.setItem(dataKey,JSON.stringify(d));return respond(200,{ok:true});
   }
   return respond(403,{error:'Account administration is unavailable in the browser demo.'});
  }catch{return respond(507,{error:'Browser demo storage is unavailable or full. Export your demo backup and clear browser storage.'})}
 };
 document.addEventListener('DOMContentLoaded',()=>{
  document.querySelectorAll('[data-demo-role]').forEach(button=>button.addEventListener('click',()=>{
   const a=accounts[button.dataset.demoRole];
   document.querySelector('#email').value=a.email;
   document.querySelector('#password').value=a.password;
   document.querySelector('#signInForm').requestSubmit();
  }));
 });
})();
