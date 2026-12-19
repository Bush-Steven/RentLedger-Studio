const {DatabaseSync}=require('node:sqlite');
const crypto=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const {collections,validate,buildAudit,redactAudit}=require('./domain');
const {createAgreement}=require('./agreement');
const {PRORATED,monthlyCharge}=require('./public/billing');
const roles=['admin','manager','accountant','viewer'];
const hashToken=s=>crypto.createHash('sha256').update(s).digest('hex');
const token=()=>crypto.randomBytes(32).toString('hex');
const scryptOptions={N:65536,r:8,p:2,maxmem:128*1024*1024};
function passwordHash(password){
 if(typeof password!=='string'||password.length<12||password.length>256)throw Object.assign(Error('Password must contain 12–256 characters'),{status:400});
 const salt=crypto.randomBytes(16).toString('hex');
 return 'scrypt-v2:'+salt+':'+crypto.scryptSync(password,salt,64,scryptOptions).toString('hex');
}
async function passwordHashAsync(password){
 if(typeof password!=='string'||password.length<12||password.length>256)fail('Password must contain 12–256 characters');
 const salt=crypto.randomBytes(16).toString('hex');
 const key=await new Promise((resolve,reject)=>crypto.scrypt(password,salt,64,scryptOptions,(err,value)=>err?reject(err):resolve(value)));
 return 'scrypt-v2:'+salt+':'+key.toString('hex');
}
function hashParts(password,stored){
 if(typeof password!=='string'||password.length>256||typeof stored!=='string')return null;
 const parts=stored.split(':'),modern=parts[0]==='scrypt-v2';
 const [salt,hex]=modern?parts.slice(1):parts;
 if(!/^[a-f0-9]{32}$/.test(salt||'')||!/^[a-f0-9]{128}$/.test(hex||''))return null;
 return {salt,expected:Buffer.from(hex,'hex'),options:modern?scryptOptions:{}};
}
function verifyPassword(password,stored){
 const p=hashParts(password,stored);if(!p)return false;
 const actual=crypto.scryptSync(password,p.salt,64,p.options),expected=p.expected;
 return actual.length===expected.length&&crypto.timingSafeEqual(actual,expected);
}
async function verifyPasswordAsync(password,stored){
 const p=hashParts(password,stored);if(!p)return false;
 const actual=await new Promise((resolve,reject)=>crypto.scrypt(password,p.salt,64,p.options,(err,key)=>err?reject(err):resolve(key)));
 return crypto.timingSafeEqual(actual,p.expected);
}
function fail(message,status=400){throw Object.assign(Error(message),{status})}
function openStore(filename){
 if(filename!==':memory:')fs.mkdirSync(path.dirname(path.resolve(filename)),{recursive:true,mode:0o700});
 const db=new DatabaseSync(filename);
 const dummyPassword=passwordHash('unused-dummy-password-'+token());
 db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, settings TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS records (collection TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(collection,id));
 CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL, role TEXT NOT NULL, password TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1);
 CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), csrf TEXT NOT NULL, expires INTEGER NOT NULL, last_seen INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, time TEXT NOT NULL, actor TEXT NOT NULL, body TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS notifications (id TEXT PRIMARY KEY, dedupe TEXT NOT NULL UNIQUE, time TEXT NOT NULL, kind TEXT NOT NULL, message TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS notification_reads (user_id TEXT NOT NULL REFERENCES users(id), notification_id TEXT NOT NULL REFERENCES notifications(id), PRIMARY KEY(user_id,notification_id));
 CREATE TABLE IF NOT EXISTS agreements (id TEXT PRIMARY KEY, lease_id TEXT NOT NULL, body TEXT NOT NULL, signed_date TEXT, signed_by TEXT, signed_at TEXT);
 CREATE TABLE IF NOT EXISTS agreement_shares (id TEXT PRIMARY KEY, agreement_id TEXT NOT NULL REFERENCES agreements(id), token_hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER);
 CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
 CREATE INDEX IF NOT EXISTS notification_time ON notifications(time);`);
 if(!db.prepare('PRAGMA table_info(sessions)').all().some(c=>c.name==='last_seen')){
  db.exec('ALTER TABLE sessions ADD COLUMN last_seen INTEGER NOT NULL DEFAULT 0');
  db.exec('DELETE FROM sessions');
 }
 if(!db.prepare('SELECT id FROM workspace WHERE id=1').get())
  db.prepare('INSERT INTO workspace VALUES(1,0,?)').run(JSON.stringify({name:'My Apartments',currency:'KES'}));
 function transaction(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}
 const publicUser=u=>u?{id:u.id,email:u.email,name:u.name,role:u.role,enabled:!!u.enabled}:null;
 function userCount(){return db.prepare('SELECT count(*) n FROM users').get().n}
 function createUser({email,name,role,password}){
  email=String(email||'').trim().toLowerCase();name=String(name||'').trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||!name||name.length>120||!roles.includes(role))fail('Invalid user details');
  if(db.prepare('SELECT id FROM users WHERE email=?').get(email))fail('Email already exists',409);
  const u={id:crypto.randomUUID(),email,name,role,enabled:1};
  db.prepare('INSERT INTO users(id,email,name,role,password,enabled) VALUES(?,?,?,?,?,1)').run(u.id,email,name,role,passwordHash(password));
  return publicUser(u);
 }
 function securityAudit(actor,action,subject){
  const time=new Date().toISOString(),body={time,actor:actor.name,actorId:actor.id,collection:'accounts',recordId:subject.id,action,before:null,after:{email:subject.email,role:subject.role}};
  db.prepare('INSERT INTO audit(time,actor,body) VALUES(?,?,?)').run(time,actor.id,JSON.stringify(body));
 }
 function bootstrap(email,password){
  if(userCount())return;
  if(!email||!password)fail('Set INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD to initialize the database');
  createUser({email,password,name:'Administrator',role:'admin'});
 }
 function finishLogin(u){
  const raw=token(),csrf=token(),now=Date.now(),expires=now+8*3600000;
  db.prepare('DELETE FROM sessions WHERE expires<=? OR last_seen<=?').run(now,now-30*60000);
  db.prepare('INSERT INTO sessions(token_hash,user_id,csrf,expires,last_seen) VALUES(?,?,?,?,?)').run(hashToken(raw),u.id,csrf,expires,now);
  return {raw,csrf,user:publicUser(u),expires};
 }
 function login(email,password){
  const u=db.prepare('SELECT * FROM users WHERE email=?').get(String(email||'').trim().toLowerCase());
  const valid=verifyPassword(password,u?.password||dummyPassword);
  if(!u||!u.enabled||!valid)return null;
  return finishLogin(u);
 }
 async function loginAsync(email,password){
  const u=db.prepare('SELECT * FROM users WHERE email=?').get(String(email||'').trim().toLowerCase());
  const valid=await verifyPasswordAsync(password,u?.password||dummyPassword);
  if(!u||!u.enabled||!valid)return null;
  const current=db.prepare('SELECT * FROM users WHERE id=? AND enabled=1').get(u.id);
  if(!current||current.password!==u.password)return null;
  return finishLogin(current);
 }
 function touchSession(raw,now=Date.now()){
  if(!raw||!/^[a-f0-9]{64}$/.test(raw))return;
  db.prepare('UPDATE sessions SET last_seen=? WHERE token_hash=? AND last_seen<? AND expires>? AND last_seen>?')
   .run(now,hashToken(raw),now-60000,now,now-30*60000);
 }
 function session(raw,{touch=true}={}){
  if(!raw||!/^[a-f0-9]{64}$/.test(raw))return null;
  const now=Date.now(),hash=hashToken(raw);
  const row=db.prepare('SELECT u.*,s.csrf,s.last_seen FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>? AND s.last_seen>? AND u.enabled=1').get(hash,now,now-30*60000);
  if(row&&touch&&now-row.last_seen>60000)touchSession(raw,now);
  return row?{user:publicUser(row),csrf:row.csrf}:null;
 }
 function logout(raw){if(raw)db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hashToken(raw))}
 function read(){
  const meta=db.prepare('SELECT * FROM workspace WHERE id=1').get();
  const d={revision:meta.revision,settings:JSON.parse(meta.settings),audit:db.prepare('SELECT body FROM audit ORDER BY id DESC LIMIT 500').all().map(r=>redactAudit(JSON.parse(r.body)))};
  for(const k of collections)d[k]=[];
  for(const r of db.prepare('SELECT collection,body FROM records ORDER BY rowid').all())if(collections.includes(r.collection))d[r.collection].push(JSON.parse(r.body));
  return d;
 }
 const allowed={admin:collections,manager:collections,accountant:['payments','expenses'],viewer:[]};
 function project(d,user){
  if(user.role==='admin')return d;
  if(user.role==='manager')return {...d,audit:d.audit.filter(a=>a.collection!=='accounts')};
  return {...d,tenants:d.tenants.map(({id,name})=>({id,name})),
   maintenance:d.maintenance.map(({technicianName,technicianPhone,technicianCompany,...record})=>record),audit:[]};
 }
 function notify(key,kind,message){
  db.prepare('INSERT OR IGNORE INTO notifications VALUES(?,?,?,?,?)').run(crypto.randomUUID(),key,new Date().toISOString(),kind,message);
 }
 function write(next,user){
  return transaction(()=>{
   const old=read(),visible=project(old,user),restoring=!!next.restoreHistory;if(next.revision!==old.revision)fail('Records changed. Reload before saving.',409);
   if((next.resetHistory||next.restoreHistory)&&user.role!=='admin')fail('Only administrators can replace the workspace',403);
   const changed=collections.filter(k=>JSON.stringify(visible[k])!==JSON.stringify(next[k]));
   if(changed.some(k=>!allowed[user.role]?.includes(k)))fail('Your role cannot change these records',403);
   const settingsChanged=JSON.stringify(old.settings)!==JSON.stringify(next.settings);
   if(settingsChanged&&user.role!=='admin')fail('Only administrators can change settings',403);
   if(!changed.length&&!settingsChanged)return visible;
   next={...old,...Object.fromEntries(changed.map(k=>[k,next[k]])),settings:settingsChanged?next.settings:old.settings};
   if(changed.includes('leases')){
    const previous=new Map(old.leases.map(l=>[l.id,l]));
    const ids=new Set(next.leases.map(l=>l.id));
    if(!restoring&&old.leases.some(l=>l.status!=='Pending'&&!ids.has(l.id)))
     fail('Active and ended leases must be retained for the financial record',409);
    next.leases=next.leases.map(l=>{
     const prior=previous.get(l.id);
     if(!prior)return {...l,billingPolicy:restoring?(l.billingPolicy||'full-month-v1'):PRORATED};
     // Preserve the billing rules of existing leases, including records created before versioning.
     const copy={...l};if(prior.billingPolicy)copy.billingPolicy=prior.billingPolicy;else delete copy.billingPolicy;
     if(prior.status!=='Pending'&&['unitId','tenantId','start','rent','deposit'].some(k=>copy[k]!==prior[k]))
      fail('Financial terms of an active or ended lease cannot be changed. Create a new lease for a renewal.',409);
     if(prior.status!=='Pending'&&copy.status==='Pending'||prior.status==='Ended'&&copy.status!=='Ended')
      fail('An active or ended lease cannot return to an earlier status',409);
     if(prior.status==='Ended'&&copy.end!==prior.end)fail('An ended lease cannot be changed',409);
     return copy;
    });
   }
   try{validate(next)}catch(err){fail(err.message,400)}
   if(!restoring){
    const existing=new Set(old.tenants.map(t=>t.id));
    for(const t of next.tenants)if(!existing.has(t.id)&&['phone','address','emergencyName','emergencyPhone'].some(k=>!String(t[k]||'').trim()))
     fail('New tenants require phone, address and emergency contact name and phone');
   }
   for(const k of changed){
    db.prepare('DELETE FROM records WHERE collection=?').run(k);
    const insert=db.prepare('INSERT INTO records VALUES(?,?,?)');
    for(const x of next[k])insert.run(k,x.id,JSON.stringify(x));
   }
   db.prepare('UPDATE workspace SET revision=revision+1,settings=? WHERE id=1').run(JSON.stringify(next.settings));
   const changes=buildAudit({...old,audit:[]},next);
   for(const c of changes){
    c.actor=user.name;c.actorId=user.id;
    db.prepare('INSERT INTO audit(time,actor,body) VALUES(?,?,?)').run(c.time,user.id,JSON.stringify(c));
    if(c.collection==='payments'&&c.action==='Created')notify('payment:'+c.recordId,'payment','A payment was recorded.');
    if(c.collection==='maintenance'&&c.action==='Created')notify('maintenance:'+c.recordId,'maintenance','A maintenance request was added.');
   }
   return project(read(),user);
  });
 }
 function scan(){
  const d=read(),now=new Date(),day=now.toISOString().slice(0,10),month=day.slice(0,7);
  const units=new Map(d.units.map(u=>[u.id,u.name])),paidByLease=new Map();
  for(const p of d.payments)if((!p.kind||p.kind==='Rent')&&(p.period||p.date.slice(0,7))===month)
   paidByLease.set(p.leaseId,(paidByLease.get(p.leaseId)||0)+p.amount);
  for(const l of d.leases.filter(x=>x.status==='Active')){
   const days=Math.round((Date.parse(l.end)-Date.parse(day))/86400000);
   if(days>=0&&days<=30)notify('expiry:'+l.id+':'+l.end,'lease','Lease for unit '+(units.get(l.unitId)||'')+' ends on '+l.end+'.');
   const paid=paidByLease.get(l.id)||0;
   if(day.slice(8)>='05'&&l.start.slice(0,7)<=month&&l.end.slice(0,7)>=month&&paid<monthlyCharge(l,month))
    notify('due:'+l.id+':'+month,'overdue','Rent remains due for unit '+(units.get(l.unitId)||'')+' for '+month+'.');
  }
  for(const m of d.maintenance.filter(x=>x.priority==='High'&&x.status!=='Resolved'))
   notify('urgent:'+m.id,'maintenance','A high-priority maintenance request is open.');
 }
 function notifications(userId){
  return db.prepare('SELECT n.id,n.time,n.kind,n.message,CASE WHEN r.notification_id IS NULL THEN 0 ELSE 1 END AS read FROM notifications n LEFT JOIN notification_reads r ON r.notification_id=n.id AND r.user_id=? ORDER BY n.time DESC LIMIT 100').all(userId);
 }
 function markRead(userId,id){
  if(id==='all')db.prepare('INSERT OR IGNORE INTO notification_reads SELECT ?,id FROM notifications').run(userId);
  else db.prepare('INSERT OR IGNORE INTO notification_reads SELECT ?,id FROM notifications WHERE id=?').run(userId,id);
 }
 function agreementAudit(actor,action,id){
  const time=new Date().toISOString(),body={time,actor:actor.name,actorId:actor.id,collection:'agreements',recordId:id,action,before:null,after:null};
  db.prepare('INSERT INTO audit(time,actor,body) VALUES(?,?,?)').run(time,actor.id,JSON.stringify(body));
 }
 function saveAgreement(leaseId,terms,actor){
  if(!['admin','manager'].includes(actor.role))fail('Agreement access required',403);
  return transaction(()=>{
   const a=createAgreement(read(),leaseId,terms,actor);
   db.prepare('INSERT INTO agreements(id,lease_id,body) VALUES(?,?,?)').run(a.id,a.leaseId,JSON.stringify(a));
   agreementAudit(actor,'Created',a.id);return a;
  });
 }
 function getAgreement(id){
  const row=db.prepare('SELECT * FROM agreements WHERE id=?').get(id);
  if(!row)fail('Agreement not found',404);
  return {...JSON.parse(row.body),signedDate:row.signed_date,signedAt:row.signed_at};
 }
 function listAgreements(leaseId){
  const rows=leaseId?db.prepare('SELECT id FROM agreements WHERE lease_id=? ORDER BY rowid DESC LIMIT 500').all(leaseId):
   db.prepare('SELECT id FROM agreements ORDER BY rowid DESC LIMIT 500').all();
  return rows.map(r=>{const a=getAgreement(r.id);return {id:a.id,leaseId:a.leaseId,createdAt:a.createdAt,tenantName:a.tenantName,unitName:a.unitName,signedDate:a.signedDate}});
 }
 function recordSignedAgreement(id,date,actor){
  if(!['admin','manager'].includes(actor.role))fail('Agreement access required',403);
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)
   fail('Invalid signing date');
  return transaction(()=>{
   const a=getAgreement(id),today=new Date().toISOString().slice(0,10);
   if(date<a.createdAt.slice(0,10)||date>today)fail('Signing date must be between creation and today');
   if(a.signedDate)fail('A signed copy has already been recorded',409);
   db.prepare('UPDATE agreements SET signed_date=?,signed_by=?,signed_at=? WHERE id=?').run(date,actor.id,new Date().toISOString(),id);
   agreementAudit(actor,'Signed copy recorded',id);return getAgreement(id);
  });
 }
 function createAgreementShare(id,actor){
  if(!['admin','manager'].includes(actor.role))fail('Agreement access required',403);
  return transaction(()=>{
   getAgreement(id);
   const now=Date.now();
   if(db.prepare('SELECT count(*) n FROM agreement_shares WHERE agreement_id=? AND revoked_at IS NULL AND expires_at>?').get(id,now).n>=10)
    fail('Revoke an existing link before creating another',409);
   const shareId=crypto.randomUUID(),raw=token(),expires=now+72*3600000;
   db.prepare('INSERT INTO agreement_shares VALUES(?,?,?,?,?,NULL)').run(shareId,id,hashToken(raw),now,expires);
   agreementAudit(actor,'Created sharing link',id);
   return {id:shareId,token:raw,expiresAt:new Date(expires).toISOString()};
  });
 }
 function listAgreementShares(id){
  getAgreement(id);
  return db.prepare('SELECT id,created_at,expires_at,revoked_at FROM agreement_shares WHERE agreement_id=? ORDER BY created_at DESC LIMIT 50').all(id)
   .map(x=>({id:x.id,createdAt:new Date(x.created_at).toISOString(),expiresAt:new Date(x.expires_at).toISOString(),revoked:!!x.revoked_at}));
 }
 function revokeAgreementShare(id,shareId,actor){
  if(!['admin','manager'].includes(actor.role))fail('Agreement access required',403);
  const result=db.prepare('UPDATE agreement_shares SET revoked_at=? WHERE id=? AND agreement_id=? AND revoked_at IS NULL').run(Date.now(),shareId,id);
  if(!result.changes)fail('Active sharing link not found',404);
  agreementAudit(actor,'Revoked sharing link',id);
 }
 function openAgreementShare(raw){
  if(typeof raw!=='string'||!/^[a-f0-9]{64}$/.test(raw))fail('Link unavailable or expired',404);
  const row=db.prepare('SELECT agreement_id FROM agreement_shares WHERE token_hash=? AND revoked_at IS NULL AND expires_at>?').get(hashToken(raw),Date.now());
  if(!row)fail('Link unavailable or expired',404);
  const a=getAgreement(row.agreement_id);
  return {id:a.id,createdAt:a.createdAt,sections:a.sections,signatories:a.signatories,jurisdiction:a.jurisdiction};
 }
 function listUsers(){return db.prepare('SELECT id,email,name,role,enabled FROM users ORDER BY name').all().map(publicUser)}
 function updateUser(id,patch,actor){
  const u=db.prepare('SELECT * FROM users WHERE id=?').get(id);if(!u)fail('User not found',404);
  if(id===actor.id)fail('Use Account to change your own password');
  const role=patch.role||u.role,enabled=patch.enabled===undefined?u.enabled:Number(!!patch.enabled);
  if(!roles.includes(role))fail('Invalid role');
  const password=patch.password?passwordHash(patch.password):u.password;
  transaction(()=>{
   db.prepare('UPDATE users SET role=?,enabled=?,password=? WHERE id=?').run(role,enabled,password,id);
   db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);
   securityAudit(actor,'Updated account',{...u,role});
  });
  return publicUser({...u,role,enabled});
 }
 function changePassword(userId,oldPassword,newPassword){
  const u=db.prepare('SELECT * FROM users WHERE id=?').get(userId);
  if(!u||!verifyPassword(oldPassword,u.password))fail('Current password is incorrect',403);
  const h=passwordHash(newPassword);
  transaction(()=>{db.prepare('UPDATE users SET password=? WHERE id=?').run(h,userId);db.prepare('DELETE FROM sessions WHERE user_id=?').run(userId);securityAudit(u,'Changed password',u)});
 }
 async function changePasswordAsync(userId,oldPassword,newPassword){
  const u=db.prepare('SELECT * FROM users WHERE id=? AND enabled=1').get(userId);
  if(!u||!await verifyPasswordAsync(oldPassword,u.password))fail('Current password is incorrect',403);
  const h=await passwordHashAsync(newPassword);
  transaction(()=>{
   const result=db.prepare('UPDATE users SET password=? WHERE id=? AND password=? AND enabled=1').run(h,userId,u.password);
   if(!result.changes)fail('Account changed. Sign in again.',409);
   db.prepare('DELETE FROM sessions WHERE user_id=?').run(userId);securityAudit(u,'Changed password',u);
  });
 }
 return {db,bootstrap,login,loginAsync,session,touchSession,logout,read,project,write,scan,notifications,markRead,saveAgreement,getAgreement,listAgreements,recordSignedAgreement,createAgreementShare,listAgreementShares,revokeAgreementShare,openAgreementShare,createUser,securityAudit,listUsers,updateUser,changePassword,changePasswordAsync,close:()=>db.close()};
}
module.exports={openStore,roles,passwordHash,verifyPassword};
