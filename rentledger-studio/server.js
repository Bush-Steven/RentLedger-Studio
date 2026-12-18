const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const root = __dirname;
const file = path.join(root, 'data.json');
const today = () => new Date().toISOString().slice(0,10);
const dateOffset = n => new Date(Date.now()+n*86400000).toISOString().slice(0,10);
const id = () => crypto.randomUUID();
function demo(){
 const units = Array.from({length:12},(_,i)=>({id:'u'+i, name:String(101+Math.floor(i/4)*100+i%4), type:i%4===3?'2 bedroom':'1 bedroom', rent:i%4===3?45000:30000, status:i===10?'Maintenance':i===11?'Vacant':'Occupied'}));
 const names=['Amina Hassan','Daniel Mwangi','Grace Wanjiku','David Otieno','Faith Njeri','Brian Kamau','Sarah Achieng','Joseph Kariuki','Lydia Chebet','Peter Kiptoo'];
 const tenants=names.map((name,i)=>({id:'t'+i,name,phone:'',email:''}));
 const firstMonth=new Date();firstMonth.setDate(1);firstMonth.setMonth(firstMonth.getMonth()-5);
 const leases=tenants.map((t,i)=>({id:'l'+i,unitId:'u'+i,tenantId:t.id,start:firstMonth.toISOString().slice(0,10),end:dateOffset(245),rent:units[i].rent,deposit:units[i].rent,status:'Active'}));
 const payments=[];
 for(let m=0;m<6;m++) for(let i=0;i<10;i++){
   if(m===0 && i>7) continue;
   const d=new Date(); d.setDate(1); d.setMonth(d.getMonth()-m); d.setDate(Math.min(3+i, new Date().getDate()));
   payments.push({id:id(),leaseId:'l'+i,amount:units[i].rent,date:d.toISOString().slice(0,10),kind:'Rent',period:d.toISOString().slice(0,7),method:'M-Pesa',reference:'DEMO-'+m+'-'+i});
 }
 return {revision:0,demo:true,settings:{name:'Parkview Apartments',currency:'KES'},units,tenants,leases,payments,expenses:[{id:id(),description:'Common area cleaning',amount:12000,date:today(),category:'Cleaning'}],maintenance:[{id:id(),unitId:'u10',description:'Plumbing repair',priority:'High',status:'Open',date:today()}]};
}
function save(data){const tmp=file+'.tmp';fs.writeFileSync(tmp,JSON.stringify(data,null,2));fs.renameSync(tmp,file);}
if(!fs.existsSync(file)) save(demo());
const collections=['units','tenants','leases','payments','expenses','maintenance'];
function buildAudit(old,next){
 const changes=[];
 const safeSettings=s=>({...s,heroImage:s.heroImage?'[Property photo]':undefined});
 if(JSON.stringify(old.settings)!==JSON.stringify(next.settings))changes.push({time:new Date().toISOString(),collection:'settings',recordId:'workspace',action:'Updated',before:safeSettings(old.settings),after:safeSettings(next.settings)});
 for(const k of collections){
  const before=new Map(old[k].map(x=>[x.id,x])),after=new Map(next[k].map(x=>[x.id,x]));
  for(const key of new Set([...before.keys(),...after.keys()])){
   const a=before.get(key)||null,b=after.get(key)||null;
   if(JSON.stringify(a)!==JSON.stringify(b))changes.push({time:new Date().toISOString(),collection:k,recordId:key,action:!a?'Created':!b?'Deleted':'Updated',before:a,after:b});
  }
 }
 return [...changes,...(old.audit||[])];
}
function validate(d){
 if(!d || !d.settings || typeof d.settings.name!=='string' || !['KES','USD','GBP','EUR','UGX','TZS','ZAR','NGN','GHS'].includes(d.settings.currency)) throw Error('Invalid settings');
 if(d.settings.heroImage && (typeof d.settings.heroImage!=='string'||d.settings.heroImage.length>2500000||!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(d.settings.heroImage)))throw Error('Invalid property photo');
 for(const k of collections) if(!Array.isArray(d[k]) || d[k].some(x=>!x || typeof x.id!=='string') || new Set(d[k].map(x=>x.id)).size!==d[k].length) throw Error('Invalid '+k);
 const has=(k,v)=>d[k].some(x=>x.id===v);
 const money=v=>typeof v==='number' && Number.isFinite(v) && v>=0;
 const date=v=>typeof v==='string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
 for(const u of d.units) if(!u.name || !u.type || !money(u.rent) || !['Occupied','Vacant','Maintenance'].includes(u.status)) throw Error('Invalid unit');
 if(new Set(d.units.map(u=>u.name.trim().toLowerCase())).size!==d.units.length) throw Error('Unit names must be unique');
 for(const t of d.tenants){
  if(typeof t.name!=='string'||!t.name.trim())throw Error('Tenant name required');
  for(const key of ['phone','email','address','contactPreference','documentType','documentNumber','verification','emergencyName','emergencyPhone','emergencyRelationship','occupation','employer','notes'])
   if(t[key]!=null&&(typeof t[key]!=='string'||t[key].length>4000))throw Error('Invalid tenant detail: '+key);
  if(t.verification&&!['Not verified','Pending','Verified'].includes(t.verification))throw Error('Invalid ID verification status');
 }
 for(const l of d.leases) if(!has('units',l.unitId)||!has('tenants',l.tenantId)||!money(l.rent)||!money(l.deposit)||!date(l.start)||!date(l.end)||l.end<l.start||!['Active','Ended','Pending'].includes(l.status)) throw Error('Invalid lease');
 const active=d.leases.filter(l=>l.status==='Active');
 if(new Set(active.map(l=>l.unitId)).size!==active.length) throw Error('A unit can have only one active lease');
 for(const p of d.payments) {
  if(!has('leases',p.leaseId)||!money(p.amount)||p.amount===0||!date(p.date)) throw Error('Invalid payment');
  if(p.kind && !['Rent','Deposit','Deposit refund'].includes(p.kind)) throw Error('Invalid payment type');
  if((!p.kind||p.kind==='Rent') && p.period && !/^\d{4}-(0[1-9]|1[0-2])$/.test(p.period)) throw Error('Invalid rent period');
  if(!p.kind||p.kind==='Rent'){
   const l=d.leases.find(x=>x.id===p.leaseId),period=p.period||p.date.slice(0,7);
   if(period<l.start.slice(0,7)||period>l.end.slice(0,7)) throw Error('Billing month must be within the lease dates');
  }
 }
 for(const e of d.expenses) if(!e.description||!money(e.amount)||!date(e.date)) throw Error('Invalid expense');
 for(const m of d.maintenance) if(!has('units',m.unitId)||!m.description||!date(m.date)||!['Open','In progress','Resolved'].includes(m.status)) throw Error('Invalid maintenance request');
}
http.createServer(async(req,res)=>{
 const send=(code,obj)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj));};
 if(req.url==='/api/data' && req.method==='GET') return send(200,JSON.parse(fs.readFileSync(file)));
 if(req.url==='/api/data' && req.method==='PUT'){
  if(req.headers.origin && req.headers.origin!== 'http://'+req.headers.host) return send(403,{error:'Origin rejected'});
  let body=''; for await(const chunk of req){body+=chunk;if(body.length>5000000){return send(413,{error:'File too large'});}}
  try{const d=JSON.parse(body), old=JSON.parse(fs.readFileSync(file)); if(d.revision!==old.revision) return send(409,{error:'Records changed elsewhere. Reload before saving.'});validate(d);d.audit=d.resetHistory&&collections.every(k=>d[k].length===0)?[]:d.restoreHistory&&Array.isArray(d.audit)?d.audit:buildAudit(old,d);delete d.resetHistory;delete d.restoreHistory;d.revision=old.revision+1;save(d);return send(200,d);}catch(e){return send(400,{error:e.message});}
 }
 const name=req.url==='/'?'index.html':req.url.slice(1);
 if(req.method==='GET' && ['index.html','app.js','style.css','studio.css','hero.jpg'].includes(name)){
  res.writeHead(200,{'Content-Type':({html:'text/html',js:'text/javascript',css:'text/css',jpg:'image/jpeg'})[name.split('.').pop()]});return fs.createReadStream(path.join(root,name)).pipe(res);
 }
 res.writeHead(404);res.end('Not found');
}).listen(Number(process.env.PORT)||3000,'127.0.0.1',()=>console.log('Rental Manager running at http://localhost:'+(process.env.PORT||3000)));
