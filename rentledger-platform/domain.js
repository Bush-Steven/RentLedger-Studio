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

module.exports={collections,buildAudit,validate};
