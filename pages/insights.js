// Shared, deterministic rental analytics for the browser and hosted workspace.
(function(root){
 const billing=typeof module!=='undefined'&&module.exports?require('./billing'):root.RentLedgerBilling;
 const round=n=>Math.round((n+Number.EPSILON)*100)/100;
 function shiftMonth(month,delta){
  const [y,m]=month.split('-').map(Number),d=new Date(Date.UTC(y,m-1+delta,1));
  return d.toISOString().slice(0,7);
 }
 function monthEnd(month){
  const [y,m]=month.split('-').map(Number);
  return month+'-'+String(new Date(Date.UTC(y,m,0)).getUTCDate()).padStart(2,'0');
 }
 function analyze(data,filters){
  const {month,unitId='',months=6,today}=filters;
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||!/^\d{4}-\d{2}-\d{2}$/.test(today)||month>today.slice(0,7)||!([6,12].includes(months)))throw Error('Invalid analytics period');
  const units=data.units.filter(u=>!unitId||u.id===unitId),unitIds=new Set(units.map(u=>u.id));
  const scopedLeases=data.leases.filter(l=>unitIds.has(l.unitId));
  const leases=scopedLeases.filter(l=>l.status!=='Pending'),leaseIds=new Set(scopedLeases.map(l=>l.id));
  const payments=data.payments.filter(p=>leaseIds.has(p.leaseId)&&(!p.kind||p.kind==='Rent'));
  const expenses=unitId?[]:data.expenses;
  function measure(m,detail=false){
   const cutoff=monthEnd(m)<today?monthEnd(m):today;
   const byLease=new Map();
   let cash=0;
   for(const p of payments){
    if(p.date>cutoff)continue;
    if(p.date.slice(0,7)===m)cash+=p.amount;
    const period=p.period||p.date.slice(0,7);
    if(period>m)continue;
    if(!byLease.has(p.leaseId))byLease.set(p.leaseId,new Map());
    const periods=byLease.get(p.leaseId);periods.set(period,(periods.get(period)||0)+p.amount);
   }
   let billed=0,allocated=0,outstanding=0;
   const occupied=new Set(),byUnit=new Map(units.map(u=>[u.id,{unitId:u.id,charge:0,paid:0,outstanding:0}]));
   for(const l of leases){
    const periods=byLease.get(l.id)||new Map();
    let applied=0;
    for(const [period,amount] of periods)applied+=Math.min(amount,billing.monthlyCharge(l,period));
    const charge=billing.monthlyCharge(l,m),paid=Math.min(periods.get(m)||0,charge);
    const due=Math.max(0,round(billing.chargeThrough(l,m)-applied));
    billed+=charge;allocated+=paid;outstanding+=due;
    if(l.start<=cutoff&&l.end>=cutoff)occupied.add(l.unitId);
    if(detail){const row=byUnit.get(l.unitId);row.charge=round(row.charge+charge);row.paid=round(row.paid+paid);row.outstanding=round(row.outstanding+due)}
   }
   const cost=expenses.filter(e=>e.date.slice(0,7)===m&&e.date<=cutoff).reduce((n,e)=>n+e.amount,0);
   return {month:m,billed:round(billed),cash:round(cash),expenses:unitId?null:round(cost),net:unitId?null:round(cash-cost),
    allocated:round(allocated),collectionRate:billed?round(allocated/billed*100):null,
    outstanding:round(outstanding),occupied:occupied.size,units:units.length,
    occupancy:units.length?round(occupied.size/units.length*100):null,
    rows:detail?[...byUnit.values()].map(r=>({...r,occupied:occupied.has(r.unitId)})):[]};
  }
  const trend=Array.from({length:months},(_,i)=>measure(shiftMonth(month,i-months+1)));
  return {current:measure(month,true),previous:measure(shiftMonth(month,-1)),trend};
 }
 const api={analyze,shiftMonth,monthEnd};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else root.RentLedgerInsights=api;
})(globalThis);
