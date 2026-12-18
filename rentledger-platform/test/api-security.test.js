const test=require('node:test'),assert=require('node:assert/strict');
const {openStore}=require('../store');
const {createServer}=require('../server');
const password='test-only-api-password-123';

test('API authorization, CSRF, idle expiry and password revocation',async t=>{
 const store=openStore(':memory:');
 store.bootstrap('owner@example.test',password);
 for(const role of ['manager','accountant','viewer'])
  store.createUser({name:role,email:role+'@example.test',role,password});
 const origin='http://localhost:3000';
 const {server}=createServer({store,env:{PORT:'3000'}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>{server.close();store.close()});
 const base='http://127.0.0.1:'+server.address().port;
 async function request(path,{method='GET',session,body,from=origin,csrf}={}){
  const headers={};
  if(from)headers.origin=from;
  if(session)headers.cookie=session.cookie;
  if(csrf!==undefined||session)headers['x-csrf-token']=csrf??session.csrf;
  if(body!==undefined)headers['content-type']='application/json';
  return fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
 }
 async function login(email){
  const r=await request('/api/login',{method:'POST',body:{email,password}});
  assert.equal(r.status,200);
  return {cookie:r.headers.get('set-cookie').split(';')[0],...(await r.json())};
 }
 for(const path of ['/api/session','/api/data','/api/notifications','/api/users','/api/unknown'])
  assert.equal((await request(path)).status,401,path);
 const manager=await login('manager@example.test'),viewer=await login('viewer@example.test');
 for(const s of [manager,viewer]){
  assert.equal((await request('/api/users',{session:s})).status,403);
  assert.equal((await request('/api/users',{method:'POST',session:s,body:{}})).status,403);
  assert.equal((await request('/api/logout',{method:'POST',session:s,csrf:'0'.repeat(64),body:{}})).status,403);
  assert.equal((await request('/api/data',{method:'PUT',session:s,from:'https://evil.example',body:{}})).status,403);
 }
 const data=await (await request('/api/data',{session:viewer})).json();
 data.settings.name='Unauthorized change';
 assert.equal((await request('/api/data',{method:'PUT',session:viewer,body:data})).status,403);
 const managerData=await (await request('/api/data',{session:manager})).json();
 managerData.settings.name='Unauthorized change';
 assert.equal((await request('/api/data',{method:'PUT',session:manager,body:managerData})).status,403);
 const id=viewer.user.id;
 const old=Date.now()-20*60000;
 store.db.prepare('UPDATE sessions SET last_seen=? WHERE user_id=?').run(old,id);
 assert.equal((await request('/api/notifications',{session:viewer})).status,200);
 assert.equal(store.db.prepare('SELECT last_seen FROM sessions WHERE user_id=?').get(id).last_seen,old);
 assert.equal((await request('/api/activity',{method:'POST',session:viewer,body:{}})).status,200);
 assert(store.db.prepare('SELECT last_seen FROM sessions WHERE user_id=?').get(id).last_seen>old);
 assert.equal((await request('/api/password',{method:'POST',session:viewer,body:{current:password,password:'new-test-only-password-456'}})).status,200);
 assert.equal((await request('/api/data',{session:viewer})).status,401);
 store.db.prepare('UPDATE sessions SET last_seen=0 WHERE user_id=?').run(manager.user.id);
 assert.equal((await request('/api/notifications',{session:manager})).status,401);
});
