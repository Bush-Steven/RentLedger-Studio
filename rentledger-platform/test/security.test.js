const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {openStore,verifyPassword}=require('../store');
const {createServer}=require('../server');
const {validate,redactAudit}=require('../domain');
const password='test-only-security-password';

test('legacy hashes remain readable and idle sessions expire',()=>{
 const salt=crypto.randomBytes(16).toString('hex');
 const legacy=salt+':'+crypto.scryptSync(password,salt,64).toString('hex');
 assert(verifyPassword(password,legacy));
 const store=openStore(':memory:');
 try{
  store.bootstrap('owner@example.test',password);
  const session=store.login('owner@example.test',password);
  assert(store.session(session.raw));
  store.db.prepare('UPDATE sessions SET last_seen=0').run();
  assert.equal(store.session(session.raw),null);
 }finally{store.close()}
});

test('rejects unexpected record fields and invalid dates',()=>{
 const store=openStore(':memory:');
 try{
  const d=store.read();
  d.units=[{id:'u1',name:'101',type:'Flat',rent:100,status:'Vacant',payload:'unexpected'}];
  assert.throws(()=>validate(d),/Unknown/);
  delete d.units[0].payload;
  d.maintenance=[{id:'m1',unitId:'u1',description:'Repair',priority:'High',status:'Open',date:'2026-02-31'}];
  assert.throws(()=>validate(d),/maintenance/);
 }finally{store.close()}
});

test('tenant audit snapshots redact contact and identity fields',()=>{
 const entry=redactAudit({collection:'tenants',before:null,after:{id:'t1',name:'Example',documentNumber:'private',phone:'private'}});
 assert.equal(entry.after.documentNumber,'[redacted]');
 assert.equal(entry.after.phone,'[redacted]');
 assert.equal(entry.after.name,'Example');
});

test('production cookies, origin checks and login throttling',async t=>{
 const store=openStore(':memory:');
 store.bootstrap('owner@example.test',password);
 const origin='https://rent.example.test';
 const {server}=createServer({store,env:{NODE_ENV:'production',PUBLIC_ORIGIN:origin}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>{server.close();store.close()});
 const base='http://127.0.0.1:'+server.address().port;
 const login=(email,pw,from=origin)=>fetch(base+'/api/login',{method:'POST',headers:{origin:from,'content-type':'application/json'},body:JSON.stringify({email,password:pw})});
 assert.equal((await login('owner@example.test',password,'https://evil.example')).status,403);
 const ok=await login('owner@example.test',password);
 assert.equal(ok.status,200);
 assert.match(ok.headers.get('set-cookie'),/^__Host-rl_session=.*; HttpOnly; SameSite=Strict; Max-Age=28800; Secure$/);
 for(let i=0;i<10;i++)assert.equal((await login('missing@example.test','wrong')).status,401);
 assert.equal((await login('missing@example.test','wrong')).status,429);
});
