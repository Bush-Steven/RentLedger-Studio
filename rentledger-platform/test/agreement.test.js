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
 const prewritten=store.saveAgreement('l1',{landlordName:'Example Owner',landlordAddress:'Example service address',landlordContact:'owner@example.test',tenantServiceAddress:'Example tenant address',propertyAddress:'Example building, Nairobi'},owner);
 assert(prewritten.sections.some(([title,body])=>title==='Utilities and services'&&body.includes('electricity')));
 assert(prewritten.sections.some(([title,body])=>title==='Security deposit'&&body.includes('fair wear and tear')));
 assert.throws(()=>store.saveAgreement('l1',{...terms,landlordName:''},owner),/landlordName/);
 const origin='https://rent.example.test';
 const {server}=createServer({store,env:{NODE_ENV:'production',PUBLIC_ORIGIN:origin}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>{server.close();store.close()});
 const base='http://127.0.0.1:'+server.address().port;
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
 assert.equal((await call('/api/agreements/'+a.id+'/shares',viewer,{})).status,403);
 const shared=await call('/api/agreements/'+a.id+'/shares',admin,{});
 assert.equal(shared.status,201);const link=await shared.json();
 assert.equal(new URL(link.url).origin,origin);
 const token=new URL(link.url).hash.slice(1);
 assert.equal((await fetch(base+'/api/shared-agreement/open',{method:'POST',headers:{origin:'https://evil.example','content-type':'application/json'},body:JSON.stringify({token})})).status,403);
 const open=()=>fetch(base+'/api/shared-agreement/open',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({token})});
 const opened=await open();assert.equal(opened.status,200);
 const publicCopy=await opened.json();assert.deepEqual(publicCopy.sections,a.sections);assert.equal(publicCopy.createdBy,undefined);
 const shares=await (await call('/api/agreements/'+a.id+'/shares',admin)).json();
 assert.equal(shares[0].token,undefined);
 assert.equal((await call('/api/agreements/'+a.id+'/shares/'+link.id+'/revoke',admin,{})).status,200);
 assert.equal((await open()).status,404);
 const changed=store.read();changed.units[0].name='Updated unit name';store.write(changed,owner);
 const saved=await (await call('/api/agreements/'+a.id,admin)).json();
 assert.deepEqual(saved.sections,a.sections);
 const date=new Date().toISOString().slice(0,10);
 assert.equal((await call('/api/agreements/'+a.id+'/signed',admin,{signedDate:date})).status,400);
 assert.equal((await call('/api/agreements/'+a.id+'/signed',admin,{signedDate:date,confirmSignedCopy:true})).status,200);
 assert.equal((await call('/api/agreements/'+a.id+'/signed',admin,{signedDate:date,confirmSignedCopy:true})).status,409);
});
