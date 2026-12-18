const test=require('node:test'),assert=require('node:assert/strict');
const {createServer}=require('../server');
const {openStore}=require('../store');
const {PRORATED,monthlyCharge,chargeThrough}=require('../public/billing');

test('production rejects insecure configuration before opening a database',()=>{
 assert.throws(()=>createServer({env:{NODE_ENV:'production'}}),/HTTPS/);
 assert.throws(()=>createServer({env:{NODE_ENV:'production',PUBLIC_ORIGIN:'http://rent.example.org'}}),/HTTPS/);
 assert.throws(()=>createServer({env:{NODE_ENV:'production',PUBLIC_ORIGIN:'https://rent.example.org',DATABASE_PATH:':memory:'}}),/persistent/);
 assert.throws(()=>createServer({env:{NODE_ENV:'production',PUBLIC_ORIGIN:'https://rent.example.org',DATABASE_PATH:require('node:path').resolve('test.sqlite'),INITIAL_ADMIN_PASSWORD:'LocalPreviewOwner2026!'}}),/bootstrap password/);
});

test('daily proration handles partial months, leap years and legacy leases',()=>{
 const l={start:'2024-02-15',end:'2024-03-10',rent:29000,billingPolicy:PRORATED};
 assert.equal(monthlyCharge(l,'2024-02'),15000);
 assert.equal(monthlyCharge(l,'2024-03'),9354.84);
 assert.equal(monthlyCharge(l,'2024-04'),0);
 assert.equal(chargeThrough(l,'2024-03'),24354.84);
 assert.equal(chargeThrough(l,'2024-01'),0);
 assert.equal(chargeThrough({...l,end:'2024-02-20'},'2024-02'),6000);
 assert.equal(chargeThrough({...l,billingPolicy:'full-month-v1'},'2024-03'),58000);
});

test('new leases receive server billing rules and active financial terms are locked',()=>{
 const store=openStore(':memory:');
 try{
  store.bootstrap('owner@example.test','test-only-owner-secret');
  const owner=store.login('owner@example.test','test-only-owner-secret').user;
  const d=store.read();
  d.units=[{id:'u',name:'101',type:'Flat',rent:30000,status:'Vacant'}];
  d.tenants=[{id:'t',name:'Tenant',phone:'0700000000',address:'Nairobi',emergencyName:'Contact',emergencyPhone:'0700000001'}];
  d.leases=[{id:'l',unitId:'u',tenantId:'t',start:'2026-01-15',end:'2026-12-31',rent:30000,deposit:30000,status:'Active',billingPolicy:'full-month-v1'}];
  const saved=store.write(d,owner);
  assert.equal(saved.leases[0].billingPolicy,PRORATED);
  const changed=store.read();changed.leases[0].rent=40000;
  assert.throws(()=>store.write(changed,owner),/Financial terms/);
  const removed=store.read();removed.leases=[];
  assert.throws(()=>store.write(removed,owner),/retained/);
 }finally{store.close()}
});
