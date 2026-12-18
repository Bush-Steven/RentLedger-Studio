const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),pub=path.join(root,'rentledger-platform/public');
const stage=root,assets=path.join(stage,'pages');
fs.mkdirSync(assets,{recursive:true});
const read=n=>fs.readFileSync(path.join(pub,n),'utf8');
const write=(n,s)=>fs.writeFileSync(path.join(assets,n),s);
for(const n of ['app.js','style.css','studio.css','agreements.js','agreement.css','agreement-terms.js'])write(n,read(n));
write('agreement.js',fs.readFileSync(path.join(root,'rentledger-platform/agreement.js'),'utf8'));
write('platform.js',read('platform.js').replace("location.replace('/login')","location.replace('../')"));
write('login.js',read('login.js').replace("location.replace('/')","location.replace('./pages/workspace.html')"));
write('login.css',read('login.css').replaceAll('/hero.jpg','./hero.jpg'));
fs.copyFileSync(path.join(pub,'hero.jpg'),path.join(assets,'hero.jpg'));
fs.copyFileSync(path.join(__dirname,'pages-demo-api.js'),path.join(assets,'demo-api.js'));
const seed=JSON.parse(fs.readFileSync(path.join(root,'rentledger-studio/example-data.json'),'utf8'));
write('demo-seed.js','window.RENTLEDGER_DEMO_SEED='+JSON.stringify(seed).replace(/</g,'\\u003c')+';');
const demoCss=`
.pages-notice{background:#fff0d1;color:#49361e;padding:7px 12px;text-align:center;font-size:12px;font-weight:600;line-height:1.4;position:relative;z-index:4;flex:none}
.demo-choices{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}
.demo-choices button{border:1px solid #cfc3b1;background:#fffaf2;color:#37332a;border-radius:24px;padding:9px 13px;font-weight:650;font-size:13px}
#manageUsers,#passwordForm{display:none!important}
`;
write('demo.css',demoCss);
let login=read('login.html')
 .replace('href="/login.css"','href="./pages/login.css"')
 .replace('<script src="/login.js" defer></script>','<link rel="stylesheet" href="./pages/demo.css">\n <script src="./pages/demo-api.js" defer></script>\n <script src="./pages/login.js" defer></script>')
 .replace('<div class="login-content">','<div class="login-content">\n    <p class="pages-notice">GitHub Pages demo · Browser-only data. Never enter real credentials or tenant information.</p>\n    <div class="demo-choices"><button type="button" data-demo-role="admin">Enter as demo owner</button><button type="button" data-demo-role="manager">Enter as demo manager</button></div>');
fs.writeFileSync(path.join(stage,'index.html'),login);
let workspace=read('index.html').replace('href="/style.css"','href="./style.css"').replace('href="/studio.css"','href="./studio.css"><link rel="stylesheet" href="./demo.css"')
 .replace('href="/agreement.css"','href="./agreement.css"')
 .replace('<script src="/agreements.js"></script>','<script src="./agreements.js"></script>')
 .replace('<script src="/agreement-terms.js"></script>','')
 .replace('<div class="studio-frame">','<div class="studio-frame"><div class="pages-notice">GitHub Pages demo · Data stays in this browser. Never enter real tenant information.</div>')
 .replace('<script src="/platform.js"></script><script src="/app.js"></script>','<script src="./demo-seed.js"></script><script src="./agreement-terms.js"></script><script src="./agreement.js"></script><script src="./demo-api.js"></script><script src="./platform.js"></script><script src="./app.js"></script>');
write('workspace.html',workspace);
fs.writeFileSync(path.join(stage,'.nojekyll'),'');
console.log('Built static demo in '+stage);
