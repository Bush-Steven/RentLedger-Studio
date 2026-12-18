const test=require('node:test'),assert=require('node:assert/strict');
const {openStore}=require('../store');
const {createServer}=require('../server');
const password='test-only-agreement-password';
const terms={landlordName:'Example Owner',landlordAddress:'Example service address',landlordContact:'owner@example.test',
 tenantServiceAddress:'Example tenant address',propertyAddress:'Example building, Nairobi',
 rentDue:'the first day of each month',paymentMethod:'agreed bank transfer',utilities:'Tenant pays metered electricity',
 depositTerms:'Refund after inspection, less lawful itemized deductions',noticeTerms:'Written notice as required by law',
 houseRules:'No subletting without written permission',maintenanceContact:'repairs@example.test',
 inventory:'Two keys and one kitchen counter',additionalSignatories:'Joint Tenant'};
test('Kenya agreement snapshots, access control and paper signing record',async t=>{
 const store=openStore(':memory:');
 store.bootstrap('owner@example.test',password);
 const owner=store.login('owner@example.test',password).user;
 store.createUser({name:'Viewer',email:'viewer@example.test',role:'viewer',password});
 const d=store.read();
 d.units=[{id:'u1',name:'101',type:'Flat',rent:30000,status:'Vacant'}];
 d.tenants=[{id:'t1',name:'Example Tenant',phone:'000',address:'Example',emergencyName:'Contact',emergencyPhone:'001'}];
 d.leases=[{id:'l1',unitId:'u1',tenantId:'t1',start:'2026-01-01',end:'2028-12-31',rent:30000,deposit:30000,status:'Active'}];
 store.write(d,owner);
 assert.throws(()=>store.saveAgreement('l1',{...terms,landlordName:''},owner),/landlordName/);
 const {server}=createServer({store,env:{PORT:'3000'}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>{server.close();store.close()});
 const base='http://127.0.0.1:'+server.address().port,origin='http://localhost:3000';
 async function login(email){
  const r=await fetch(base+'/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({email,password})});
  assert.equal(r.status,200);return {cookie:r.headers.get('set-cookie').split(';')[0],...(await r.json())};
 }
 async function call(path,s,body){
  return fetch(base+path,{method:body?'POST':'GET',headers:{origin,cookie:s.cookie,'x-csrf-token':s.csrf,...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 }
 const admin=await login('owner@example.test'),viewer=await login('viewer@example.test');
 assert.equal((await call('/api/agreements',viewer)).status,403);
 assert.equal((await call('/api/agreements',viewer,{leaseId:'l1',terms})).status,403);
 const created=await call('/api/agreements',admin,{leaseId:'l1',terms});
 assert.equal(created.status,201);const a=await created.json();
 assert.equal(a.jurisdiction,'Kenya');assert.equal(a.signatories.length,3);
 assert(a.sections.some(([title])=>title==='Security deposit'));
 const changed=store.read();changed.leases[0].rent=40000;store.write(changed,owner);
 const saved=await (await call('/api/agreements/'+a.id,admin)).json();
 assert.deepEqual(saved.sections,a.sections);
 const date=new Date().toISOString().slice(0,10);
 assert.equal((await call('/api/agreements/'+a.id+'/signed',admin,{signedDate:date})).status,400);
 assert.equal((await call('/api/agreements/'+a.id+'/signed',admin,{signedDate:date,confirmSignedCopy:true})).status,200);
 assert.equal((await call('/api/agreements/'+a.id+'/signed',admin,{signedDate:date,confirmSignedCopy:true})).status,409);
});
