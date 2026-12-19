const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const net=require('node:net');
const {openStore}=require('./store');
const PUBLIC=path.join(__dirname,'public');
const staticFiles=new Map([
 ['/','index.html'],['/index.html','index.html'],['/app.js','app.js'],['/platform.js','platform.js'],['/billing.js','billing.js'],
 ['/insights.js','insights.js'],['/insights-ui.js','insights-ui.js'],['/insights-worker.js','insights-worker.js'],['/insights.css','insights.css'],
 ['/style.css','style.css'],['/studio.css','studio.css'],['/hero.jpg','hero.jpg'],
 ['/rentledger-logo.png','rentledger-logo.png'],
 ['/logo-motion.css','logo-motion.css'],
 ['/buchi-letters.png','buchi-letters.png'],
 ['/login','login.html'],['/login.html','login.html'],['/login.css','login.css'],['/login.js','login.js']
 ,['/agreements.js','agreements.js'],['/agreement.css','agreement.css'],['/agreement-terms.js','agreement-terms.js']
 ,['/shared-agreement','shared-agreement.html'],['/shared-agreement.js','shared-agreement.js']
]);
const mime={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',jpg:'image/jpeg',png:'image/png'};
function createServer(options={}){
 const env=options.env||process.env,production=env.NODE_ENV==='production';
 const port=Number(env.PORT||3000);
 if(production){
  let origin;try{origin=new URL(env.PUBLIC_ORIGIN)}catch{}
  if(!origin||origin.protocol!=='https:'||origin.origin!==env.PUBLIC_ORIGIN||origin.username||origin.password)
   throw Error('Production requires a canonical HTTPS PUBLIC_ORIGIN without a path');
  if(!options.store&&(!env.DATABASE_PATH||!path.isAbsolute(env.DATABASE_PATH)||env.DATABASE_PATH===':memory:'))
   throw Error('Production requires an absolute persistent DATABASE_PATH');
  if(env.INITIAL_ADMIN_PASSWORD&&(
   env.INITIAL_ADMIN_PASSWORD.length<16||/LocalPreview|replace-with|change.?me|password/i.test(env.INITIAL_ADMIN_PASSWORD)))
   throw Error('Production bootstrap password must be unique and at least 16 characters');
 }
 const origins=new Set(env.PUBLIC_ORIGIN?[env.PUBLIC_ORIGIN]:['http://localhost:'+port,'http://127.0.0.1:'+port]);
 const store=options.store||openStore(env.DATABASE_PATH||path.join(__dirname,'data','rentledger.sqlite'));
 store.bootstrap(env.INITIAL_ADMIN_EMAIL,env.INITIAL_ADMIN_PASSWORD);
 const attempts=new Map(),traffic=new Map();
 const cookieName=production?'__Host-rl_session':'rl_session';
 const cookie=raw=>cookieName+'='+raw+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800'+(production?'; Secure':'');
 const expired=cookieName+'=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0'+(production?'; Secure':'');
 const getCookie=req=>(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1);
 const equal=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||!/^[a-f0-9]{64}$/.test(a)||a.length!==b.length)return false;return crypto.timingSafeEqual(Buffer.from(a),Buffer.from(b))};
 function json(res,status,obj,extra={}){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...extra});res.end(JSON.stringify(obj));
 }
 function error(message,status=400){throw Object.assign(Error(message),{status})}
 async function body(req,maxBytes=5000000){
  if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(String(req.headers['content-type']||'')))error('JSON content type required',415);
  let size=0;const chunks=[];
  for await(const chunk of req){size+=chunk.length;if(size>maxBytes)error('Request too large',413);chunks.push(chunk)}
  let value;try{value=JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}')}catch{error('Invalid JSON')}
  if(!value||typeof value!=='object'||Array.isArray(value))error('JSON object required');
  return value;
 }
 function clientIp(req){
  const forwarded=String(req.headers['x-forwarded-for']||'').split(',').pop().trim();
  return env.TRUST_PROXY==='1'&&net.isIP(forwarded)?forwarded:req.socket.remoteAddress||'unknown';
 }
 function limit(key,max){
  const now=Date.now(),entry=attempts.get(key);
  if(entry&&entry.until>now){if(entry.count>=max)error('Too many attempts. Try again later.',429);entry.count++}
  else{if(attempts.size>=10000){for(const [k,v] of attempts)if(v.until<=now)attempts.delete(k);if(attempts.size>=10000)error('Too many attempts. Try again later.',429)}attempts.set(key,{count:1,until:now+900000})}
 }
 function trafficLimit(userId,method){
  const now=Date.now(),key=userId+':'+(['GET','HEAD'].includes(method)?'read':'write');
  const max=key.endsWith(':read')?180:40;
  let bucket=traffic.get(key);
  if(!bucket||bucket.until<=now){
   if(traffic.size>=10000){for(const [k,v] of traffic)if(v.until<=now)traffic.delete(k);if(traffic.size>=10000)error('Service busy',503)}
   bucket={count:0,until:now+60000};traffic.set(key,bucket);
  }
  if(++bucket.count>max)error('Too many requests. Try again later.',429);
 }
 let passwordChecks=0,lastScan=0;
 function scanIfNeeded(){if(Date.now()-lastScan>60000){store.scan();lastScan=Date.now()}}
 const server=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Cross-Origin-Opener-Policy','same-origin');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  if(production)res.setHeader('Strict-Transport-Security','max-age=31536000');
  try{
   const url=new URL(req.url,'http://local'),p=url.pathname,method=req.method;
   if(p==='/healthz'&&method==='GET'){store.db.prepare('SELECT 1').get();return json(res,200,{status:'ok'})}
   if(!p.startsWith('/api/')){
    if((p==='/'||p==='/index.html')&&method==='GET'&&!store.session(getCookie(req),{touch:false})){
     res.writeHead(303,{Location:'/login','Cache-Control':'no-store'});return res.end();
    }
    const file=staticFiles.get(p);if(method!=='GET'||!file)return json(res,404,{error:'Not found'});
    res.writeHead(200,{'Content-Type':mime[file.split('.').pop()],'Cache-Control':file.endsWith('.html')?'no-store':'no-cache'});
    return fs.createReadStream(path.join(PUBLIC,file)).pipe(res);
   }
   if(p==='/api/shared-agreement/open'&&method==='POST'){
    if(!origins.has(req.headers.origin))error('Origin rejected',403);
    limit('share-open-ip:'+clientIp(req),120);
    const b=await body(req,1024);
    return json(res,200,store.openAgreementShare(b.token));
   }
   const raw=getCookie(req),session=store.session(raw,{touch:false});
   if(!['GET','HEAD'].includes(method)){
    if(!origins.has(req.headers.origin))error('Origin rejected',403);
    if(p!=='/api/login'&&(!session||!equal(req.headers['x-csrf-token'],session.csrf)))error('Session expired or CSRF token invalid',403);
   }
   if(p==='/api/login'&&method==='POST'){
    limit('login-ip:'+clientIp(req),60);
    const b=await body(req);
    if(typeof b.email!=='string'||b.email.length>254||typeof b.password!=='string'||b.password.length>256)error('Invalid email or password',401);
    const account='login-user:'+crypto.createHash('sha256').update(b.email.trim().toLowerCase()).digest('hex');
    limit(account,10);
    if(passwordChecks>=2)error('Sign-in service busy. Try again shortly.',503);
    passwordChecks++;let result;try{result=await store.loginAsync(b.email,b.password)}finally{passwordChecks--}
    if(!result)error('Invalid email or password',401);
    attempts.delete(account);return json(res,200,{user:result.user,csrf:result.csrf},{'Set-Cookie':cookie(result.raw)});
   }
   if(!session)return json(res,401,{error:'Sign in required'});
   const user=session.user;
   if(p!=='/api/logout')trafficLimit(user.id,method);
   // Background polling and session checks must not extend an idle session.
   if((p==='/api/data'&&method==='GET')||(p==='/api/activity'&&method==='POST')||
      (['POST','PUT','PATCH'].includes(method)&&p!=='/api/login'))store.touchSession(raw);
   if(p==='/api/session'&&method==='GET')return json(res,200,session);
   if(p==='/api/capabilities'&&method==='GET')return json(res,200,{agreementLinks:production});
   if(p==='/api/activity'&&method==='POST')return json(res,200,{ok:true});
   if(p==='/api/logout'&&method==='POST'){store.logout(raw);return json(res,200,{ok:true},{'Set-Cookie':expired})}
   if(p==='/api/data'&&method==='GET')return json(res,200,store.project(store.read(),user));
   if(p==='/api/data'&&method==='PUT')return json(res,200,store.write(await body(req),user));
   if(p==='/api/notifications'&&method==='GET'){scanIfNeeded();return json(res,200,store.notifications(user.id))}
   if(p==='/api/notifications/read'&&method==='POST'){const b=await body(req);store.markRead(user.id,String(b.id||''));return json(res,200,{ok:true})}
   if(p==='/api/password'&&method==='POST'){
    limit('password:'+user.id,10);const b=await body(req);
    if(passwordChecks>=2)error('Password service busy. Try again shortly.',503);
    passwordChecks++;try{await store.changePasswordAsync(user.id,b.current,b.password)}finally{passwordChecks--}
    return json(res,200,{ok:true},{'Set-Cookie':expired});
   }
   if(p==='/api/agreements'||p.startsWith('/api/agreements/')){
    if(!['admin','manager'].includes(user.role))error('Agreement access required',403);
    if(p==='/api/agreements'&&method==='GET'){
     const leaseId=url.searchParams.get('leaseId');
     if(leaseId&&!/^[A-Za-z0-9_-]{1,80}$/.test(leaseId))error('Invalid lease ID');
     return json(res,200,store.listAgreements(leaseId));
    }
    if(p==='/api/agreements'&&method==='POST'){
     const b=await body(req);
     if(typeof b.leaseId!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(b.leaseId))error('Invalid lease ID');
     return json(res,201,store.saveAgreement(b.leaseId,b.terms,user));
    }
    const share=p.match(/^\/api\/agreements\/([a-f0-9-]{36})\/shares(?:\/([a-f0-9-]{36})\/revoke)?$/);
    if(share){
     if(!production)error('External links require a production HTTPS deployment',409);
     if(!share[2]&&method==='GET')return json(res,200,store.listAgreementShares(share[1]));
     if(!share[2]&&method==='POST'){
      await body(req,1024);const link=store.createAgreementShare(share[1],user);
      return json(res,201,{id:link.id,expiresAt:link.expiresAt,url:env.PUBLIC_ORIGIN+'/shared-agreement#'+link.token});
     }
     if(share[2]&&method==='POST'){await body(req,1024);store.revokeAgreementShare(share[1],share[2],user);return json(res,200,{ok:true})}
    }
    const match=p.match(/^\/api\/agreements\/([a-f0-9-]{36})(\/signed)?$/);
    if(match&&!match[2]&&method==='GET')return json(res,200,store.getAgreement(match[1]));
    if(match&&match[2]&&method==='POST'){
     const b=await body(req);
     if(b.confirmSignedCopy!==true)error('Confirm that the signed paper copy is held separately');
     return json(res,200,store.recordSignedAgreement(match[1],b.signedDate,user));
    }
   }
   if(p==='/api/users'||p.startsWith('/api/users/')){
    if(user.role!=='admin')error('Administrator access required',403);
    if(p==='/api/users'&&method==='GET')return json(res,200,store.listUsers());
    if(p==='/api/users'&&method==='POST'){const created=store.createUser(await body(req));store.securityAudit(user,'Created account',created);return json(res,201,created)}
    if(/^\/api\/users\/[a-f0-9-]{36}$/.test(p)&&method==='PATCH')return json(res,200,store.updateUser(p.split('/').pop(),await body(req),user));
   }
   return json(res,404,{error:'Not found'});
  }catch(e){
   const status=e.status||500;
  if(status>=500)console.error('Request failed',crypto.randomUUID());
   if(!res.headersSent)json(res,status,{error:status>=500?'Internal server error':e.message});
  }
 });
 server.requestTimeout=15000;server.headersTimeout=10000;server.keepAliveTimeout=5000;server.maxHeadersCount=64;
 const timer=setInterval(()=>{try{store.scan()}catch(e){console.error('Notification scan failed',e.message)}},900000);
 timer.unref();
 server.on('close',()=>{clearInterval(timer);if(!options.store)store.close()});
 return {server,store,port,host:env.HOST||(production?'0.0.0.0':'127.0.0.1')};
}
if(require.main===module){
 process.umask(0o077);
 try{const app=createServer({env:{...process.env,NODE_ENV:'production'}});app.server.listen(app.port,app.host,()=>console.log('RentLedger listening on '+app.host+':'+app.port));
  for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>app.server.close(()=>process.exit(0)));
 }catch(e){console.error(e.message);process.exitCode=1}
}
module.exports={createServer};
