const collections=['units','tenants','leases','payments','expenses','maintenance'];
function redactAudit(entry){
 if(entry.collection==='maintenance'){
  const redact=record=>record&&Object.fromEntries(Object.entries(record).map(([k,v])=>
   [k,['technicianName','technicianPhone','technicianCompany'].includes(k)?'[redacted]':v]));
  return {...entry,before:redact(entry.before),after:redact(entry.after)};
 }
 if(entry.collection!=='tenants')return entry;
 const redact=record=>record&&Object.fromEntries(Object.entries(record).map(([k,v])=>[k,['id','name'].includes(k)?v:'[redacted]']));
 return {...entry,before:redact(entry.before),after:redact(entry.after)};
}
function buildAudit(old,next){
 const changes=[];
 const safeSettings=s=>({...s,heroImage:s.heroImage?'[Property photo]':undefined});
 if(JSON.stringify(old.settings)!==JSON.stringify(next.settings))changes.push({time:new Date().toISOString(),collection:'settings',recordId:'workspace',action:'Updated',before:safeSettings(old.settings),after:safeSettings(next.settings)});
 for(const k of collections){
  const before=new Map(old[k].map(x=>[x.id,x])),after=new Map(next[k].map(x=>[x.id,x]));
  for(const key of new Set([...before.keys(),...after.keys()])){
   const a=before.get(key)||null,b=after.get(key)||null;
   if(JSON.stringify(a)!==JSON.stringify(b))changes.push(redactAudit({time:new Date().toISOString(),collection:k,recordId:key,action:!a?'Created':!b?'Deleted':'Updated',before:a,after:b}));
  }
 }
 return [...changes,...(old.audit||[])];
}
function validate(d){
 if(!d || !d.settings || typeof d.settings.name!=='string' || !d.settings.name.trim() || d.settings.name.length>120 || !['KES','USD','GBP','EUR','UGX','TZS','ZAR','NGN','GHS'].includes(d.settings.currency)) throw Error('Invalid settings');
 if(Object.keys(d.settings).some(k=>!['name','currency','heroImage'].includes(k)))throw Error('Unknown setting');
 if(d.settings.heroImage && (typeof d.settings.heroImage!=='string'||d.settings.heroImage.length>2500000||!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(d.settings.heroImage)))throw Error('Invalid property photo');
 const fields={units:['name','type','rent','status'],tenants:['name','phone','email','address','contactPreference','documentType','documentNumber','verification','emergencyName','emergencyPhone','emergencyRelationship','occupation','employer','notes','occupantCount','vehicleCount','vehicles'],leases:['unitId','tenantId','start','end','rent','deposit','status','billingPolicy'],payments:['leaseId','amount','date','kind','period','method','reference'],expenses:['description','amount','date','category'],maintenance:['unitId','description','priority','date','status','serviceType','technicianName','technicianPhone','technicianCompany','repairCost']};
 let count=0;
 for(const k of collections){
  if(!Array.isArray(d[k])||d[k].length>5000||(count+=d[k].length)>15000)throw Error('Too many or invalid '+k);
  for(const x of d[k]){
   if(!x||typeof x!=='object'||Array.isArray(x)||typeof x.id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(x.id))throw Error('Invalid '+k+' ID');
   for(const [key,value] of Object.entries(x)){
    if(key!=='id'&&!fields[k].includes(key))throw Error('Unknown '+k+' field');
    if(k==='tenants'&&key==='vehicles')continue;
    if(value!=null&&(!['string','number'].includes(typeof value)||(typeof value==='string'&&value.length>4000)))throw Error('Invalid '+k+' field');
   }
  }
  if(new Set(d[k].map(x=>x.id)).size!==d[k].length)throw Error('Duplicate '+k+' ID');
 }
 const ids=Object.fromEntries(collections.map(k=>[k,new Set(d[k].map(x=>x.id))]));
 const has=(k,v)=>ids[k].has(v);
 const money=v=>typeof v==='number' && Number.isFinite(v) && v>=0 && v<=1e12;
 const date=v=>typeof v==='string' && /^(19\d{2}|20\d{2}|21\d{2})-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v;
 const text=v=>typeof v==='string'&&!!v.trim();
 for(const u of d.units) if(!text(u.name) || !text(u.type) || !money(u.rent) || !['Occupied','Vacant','Maintenance'].includes(u.status)) throw Error('Invalid unit');
 if(new Set(d.units.map(u=>u.name.trim().toLowerCase())).size!==d.units.length) throw Error('Unit names must be unique');
 for(const t of d.tenants){
  if(typeof t.name!=='string'||!t.name.trim())throw Error('Tenant name required');
  for(const key of ['phone','email','address','contactPreference','documentType','documentNumber','verification','emergencyName','emergencyPhone','emergencyRelationship','occupation','employer','notes'])
   if(t[key]!=null&&(typeof t[key]!=='string'||t[key].length>4000))throw Error('Invalid tenant detail: '+key);
  if(t.verification&&!['Not verified','Pending','Verified'].includes(t.verification))throw Error('Invalid ID verification status');
  if(t.occupantCount!==undefined&&(!Number.isInteger(t.occupantCount)||t.occupantCount<1||t.occupantCount>100))throw Error('Residents must be a whole number from 1 to 100');
  if(t.vehicleCount!==undefined&&(!Number.isInteger(t.vehicleCount)||t.vehicleCount<0||t.vehicleCount>20))throw Error('Vehicle count must be a whole number from 0 to 20');
  if(t.vehicles!==undefined){
   if(!Array.isArray(t.vehicles)||t.vehicles.length>20||t.vehicleCount===undefined||t.vehicles.length>t.vehicleCount)throw Error('Vehicle details cannot exceed the vehicle count');
   const plates=new Set();
   for(const v of t.vehicles){
    if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['registration','make','model','color','parkingBay'].includes(k))||
     typeof v.registration!=='string'||!v.registration.trim()||v.registration.length>32||
     Object.values(v).some(x=>typeof x!=='string'||x.length>80))throw Error('Invalid vehicle details');
    const plate=v.registration.replace(/\s/g,'').toUpperCase();
    if(plates.has(plate))throw Error('Duplicate vehicle registration');plates.add(plate);
   }
  }
 }
 for(const l of d.leases) if(!has('units',l.unitId)||!has('tenants',l.tenantId)||!money(l.rent)||!money(l.deposit)||!date(l.start)||!date(l.end)||l.end<l.start||Date.parse(l.end)-Date.parse(l.start)>100*366*86400000||!['Active','Ended','Pending'].includes(l.status)) throw Error('Invalid lease');
 for(const l of d.leases)if(l.billingPolicy!==undefined&&!['daily-prorated-v1','full-month-v1'].includes(l.billingPolicy))throw Error('Invalid billing policy');
 const active=d.leases.filter(l=>l.status==='Active');
 if(new Set(active.map(l=>l.unitId)).size!==active.length) throw Error('A unit can have only one active lease');
 const leases=new Map(d.leases.map(l=>[l.id,l]));
 for(const p of d.payments) {
  if(!has('leases',p.leaseId)||!money(p.amount)||p.amount===0||!date(p.date)) throw Error('Invalid payment');
  if(p.kind && !['Rent','Deposit','Deposit refund'].includes(p.kind)) throw Error('Invalid payment type');
  if((!p.kind||p.kind==='Rent') && p.period && !/^\d{4}-(0[1-9]|1[0-2])$/.test(p.period)) throw Error('Invalid rent period');
  if(!p.kind||p.kind==='Rent'){
   const l=leases.get(p.leaseId),period=p.period||p.date.slice(0,7);
   if(period<l.start.slice(0,7)||period>l.end.slice(0,7)) throw Error('Billing month must be within the lease dates');
  }
 }
 for(const e of d.expenses) if(!text(e.description)||!money(e.amount)||!date(e.date)) throw Error('Invalid expense');
 for(const m of d.maintenance){
  if(!has('units',m.unitId)||!text(m.description)||!date(m.date)||!['Open','In progress','Resolved'].includes(m.status)||!['Low','Medium','High'].includes(m.priority))throw Error('Invalid maintenance request');
  for(const key of ['serviceType','technicianName','technicianPhone','technicianCompany'])
   if(m[key]!==undefined&&(typeof m[key]!=='string'||m[key].length>(key==='technicianPhone'?40:120)))throw Error('Invalid maintenance detail: '+key);
  if(m.repairCost!==undefined&&!money(m.repairCost))throw Error('Invalid repair charge');
 }
}

if(typeof module!=='undefined'&&module.exports)module.exports={collections,buildAudit,validate,redactAudit};
else globalThis.RentLedgerDomain={collections,buildAudit,validate,redactAudit};
