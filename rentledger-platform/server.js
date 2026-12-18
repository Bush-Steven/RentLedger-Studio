const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {openStore}=require('./store');
const PUBLIC=path.join(__dirname,'public');
const staticFiles=new Map([
 ['/','index.html'],['/index.html','index.html'],['/app.js','app.js'],['/platform.js','platform.js'],
 ['/style.css','style.css'],['/studio.css','studio.css'],['/hero.jpg','hero.jpg'],
 ['/login','login.html'],['/login.html','login.html'],['/login.css','login.css'],['/login.js','login.js']
]);
const mime={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',jpg:'image/jpeg'};
function createServer(options={}){
 const env=options.env||process.env,production=env.NODE_ENV==='production';
 const port=Number(env.PORT||3000);
 if(production&&(!env.PUBLIC_ORIGIN||!/^https:\/\/[^/]+$/.test(env.PUBLIC_ORIGIN)))throw Error('Production requires an HTTPS PUBLIC_ORIGIN without a trailing slash');
 const origins=new Set(env.PUBLIC_ORIGIN?[env.PUBLIC_ORIGIN]:['http://localhost:'+port,'http://127.0.0.1:'+port]);
 const store=options.store||openStore(env.DATABASE_PATH||path.join(__dirname,'data','rentledger.sqlite'));
 store.bootstrap(env.INITIAL_ADMIN_EMAIL,env.INITIAL_ADMIN_PASSWORD);
 const attempts=new Map();
 const cookie=raw=>'rl_session='+raw+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200'+(production?'; Secure':'');
 const expired='rl_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0'+(production?'; Secure':'');
 const getCookie=req=>(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('rl_session='))?.slice(11);
 function json(res,status,obj,extra={}){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...extra});res.end(JSON.stringify(obj));
 }
 function error(message,status=400){throw Object.assign(Error(message),{status})}
 async function body(req){
  if(!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))error('JSON content type required',415);
  let size=0;const chunks=[];
  for await(const chunk of req){size+=chunk.length;if(size>5000000)error('Request too large',413);chunks.push(chunk)}
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}')}catch{error('Invalid JSON')}
 }
 function limit(req){
  const forwarded=String(req.headers['x-forwarded-for']||'').split(',').pop().trim();
  const key=env.TRUST_PROXY==='1'&&require('node:net').isIP(forwarded)?forwarded:req.socket.remoteAddress||'unknown';
  const now=Date.now(),entry=attempts.get(key);
  if(entry&&entry.until>now){if(entry.count>=10)error('Too many sign-in attempts. Try again later.',429);entry.count++}
  else{if(attempts.size>10000){for(const [k,v] of attempts)if(v.until<=now)attempts.delete(k);if(attempts.size>10000)error('Too many sign-in attempts. Try again later.',429)}attempts.set(key,{count:1,until:now+900000})}
  return ()=>attempts.delete(key);
 }
 const server=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  if(production)res.setHeader('Strict-Transport-Security','max-age=31536000');
  try{
   const url=new URL(req.url,'http://local'),p=url.pathname,method=req.method;
   if(p==='/healthz'&&method==='GET'){store.db.prepare('SELECT 1').get();return json(res,200,{status:'ok'})}
   if(!p.startsWith('/api/')){
    const file=staticFiles.get(p);if(method!=='GET'||!file)return json(res,404,{error:'Not found'});
    res.writeHead(200,{'Content-Type':mime[file.split('.').pop()],'Cache-Control':'no-cache'});
    return fs.createReadStream(path.join(PUBLIC,file)).pipe(res);
   }
   const raw=getCookie(req),session=store.session(raw);
   if(!['GET','HEAD'].includes(method)){
    if(!origins.has(req.headers.origin))error('Origin rejected',403);
    if(p!=='/api/login'&&(!session||req.headers['x-csrf-token']!==session.csrf))error('Session expired or CSRF token invalid',403);
   }
   if(p==='/api/login'&&method==='POST'){
    const reset=limit(req),b=await body(req),result=store.login(b.email,b.password);
    if(!result)error('Invalid email or password',401);
    reset();return json(res,200,{user:result.user,csrf:result.csrf},{'Set-Cookie':cookie(result.raw)});
   }
   if(!session)return json(res,401,{error:'Sign in required'});
   const user=session.user;
   if(p==='/api/session'&&method==='GET')return json(res,200,session);
   if(p==='/api/logout'&&method==='POST'){store.logout(raw);return json(res,200,{ok:true},{'Set-Cookie':expired})}
   if(p==='/api/data'&&method==='GET')return json(res,200,store.project(store.read(),user));
   if(p==='/api/data'&&method==='PUT')return json(res,200,store.write(await body(req),user));
   if(p==='/api/notifications'&&method==='GET'){store.scan();return json(res,200,store.notifications(user.id))}
   if(p==='/api/notifications/read'&&method==='POST'){const b=await body(req);store.markRead(user.id,String(b.id||''));return json(res,200,{ok:true})}
   if(p==='/api/password'&&method==='POST'){const b=await body(req);store.changePassword(user.id,b.current,b.password);return json(res,200,{ok:true},{'Set-Cookie':expired})}
   if(p==='/api/users'||p.startsWith('/api/users/')){
    if(user.role!=='admin')error('Administrator access required',403);
    if(p==='/api/users'&&method==='GET')return json(res,200,store.listUsers());
    if(p==='/api/users'&&method==='POST'){const created=store.createUser(await body(req));store.securityAudit(user,'Created account',created);return json(res,201,created)}
    if(/^\/api\/users\/[a-f0-9-]{36}$/.test(p)&&method==='PATCH')return json(res,200,store.updateUser(p.split('/').pop(),await body(req),user));
   }
   return json(res,404,{error:'Not found'});
  }catch(e){
   const status=e.status||400;
   if(status>=500)console.error('Request failed',e.message);
   if(!res.headersSent)json(res,status,{error:status>=500?'Internal server error':e.message});
  }
 });
 const timer=setInterval(()=>{try{store.scan()}catch(e){console.error('Notification scan failed',e.message)}},900000);
 timer.unref();
 server.on('close',()=>{clearInterval(timer);if(!options.store)store.close()});
 return {server,store,port,host:env.HOST||(production?'0.0.0.0':'127.0.0.1')};
}
if(require.main===module){
 try{const app=createServer();app.server.listen(app.port,app.host,()=>console.log('RentLedger listening on '+app.host+':'+app.port));
  for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>app.server.close(()=>process.exit(0)));
 }catch(e){console.error(e.message);process.exitCode=1}
}
module.exports={createServer};
