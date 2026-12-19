const test=require('node:test'),assert=require('node:assert/strict');
const {validate,redactAudit}=require('../domain');
const {openStore}=require('../store');

test('maintenance service details and charges validate and protect repairer contact data',()=>{
 const store=openStore(':memory:');
 try{
  const d=store.read();
  d.units=[{id:'u',name:'101',type:'Flat',rent:30000,status:'Vacant'}];
  const repair={id:'m',unitId:'u',description:'Leaking tap',priority:'Medium',date:'2026-12-19',status:'Open',
   serviceType:'Plumbing',technicianName:'Example Repairer',technicianPhone:'0700000000',technicianCompany:'Example Plumbing',repairCost:2500};
  d.maintenance=[repair];assert.doesNotThrow(()=>validate(d));
  for(const patch of [{repairCost:-1},{repairCost:'2500'},{technicianPhone:'x'.repeat(41)},{serviceType:12}]){
   d.maintenance=[{...repair,...patch}];assert.throws(()=>validate(d));
  }
  d.maintenance=[repair];
  const limited=store.project(d,{role:'viewer'}).maintenance[0];
  assert.equal(limited.technicianPhone,undefined);assert.equal(limited.technicianName,undefined);assert.equal(limited.repairCost,2500);
  const audit=redactAudit({collection:'maintenance',before:null,after:repair});
  assert.equal(audit.after.technicianPhone,'[redacted]');assert.equal(audit.after.repairCost,2500);
 }finally{store.close()}
});
