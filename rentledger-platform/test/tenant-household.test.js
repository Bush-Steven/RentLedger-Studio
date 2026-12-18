const test=require('node:test'),assert=require('node:assert/strict');
const {openStore}=require('../store');
const {validate,redactAudit}=require('../domain');

test('household and vehicle details are validated and withheld from limited roles',()=>{
 const store=openStore(':memory:');
 try{
  const d=store.read();
  const tenant={id:'t',name:'Tenant',phone:'0700000000',address:'Nairobi',emergencyName:'Contact',emergencyPhone:'0700000001',
   occupantCount:4,vehicleCount:2,vehicles:[{registration:'KDA 123A',make:'Toyota',model:'Corolla',color:'White',parkingBay:'B2'}]};
  d.tenants=[tenant];assert.doesNotThrow(()=>validate(d));
  for(const patch of [{occupantCount:0},{occupantCount:1.5},{vehicleCount:0},{vehicleCount:21},
   {vehicles:[{registration:''}]},{vehicles:[{registration:'KDA 123A'},{registration:'kda123a'}]},
   {vehicles:[{registration:'KDA 123A',unexpected:'value'}]}]){
   d.tenants=[{...tenant,...patch}];assert.throws(()=>validate(d));
  }
  d.tenants=[tenant];
  const limited=store.project(d,{role:'viewer'});
  assert.deepEqual(limited.tenants,[{id:'t',name:'Tenant'}]);
  const audit=redactAudit({collection:'tenants',before:null,after:tenant});
  assert.equal(audit.after.vehicles,'[redacted]');assert.equal(audit.after.occupantCount,'[redacted]');
 }finally{store.close()}
});
