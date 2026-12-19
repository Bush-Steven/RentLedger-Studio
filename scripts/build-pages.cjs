const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=process.env.RENTLEDGER_ROOT||path.resolve(__dirname,'..');
const output=process.env.PAGES_OUTPUT||root;
const pub=path.join(root,'rentledger-platform','public'),assets=path.join(output,'pages');
fs.mkdirSync(assets,{recursive:true});
const read=p=>fs.readFileSync(p,'utf8');
const write=(name,text)=>fs.writeFileSync(path.join(assets,name),text);
for(const name of ['style.css','studio.css','agreement.css','logo-motion.css','billing.js','insights.js','insights-ui.js','insights-worker.js','insights.css','agreement-terms.js','agreements.js'])
 write(name,read(path.join(pub,name)).replaceAll('/hero.jpg','./hero.jpg'));
write('domain.js',read(path.join(root,'rentledger-platform','domain.js')));
write('agreement.js',read(path.join(root,'rentledger-platform','agreement.js')));
for(const name of ['pages-local-api.js','pages-platform.js','pages-share.js'])write(name,read(path.join(__dirname,name)));
fs.copyFileSync(path.join(pub,'hero.jpg'),path.join(assets,'hero.jpg'));
fs.copyFileSync(path.join(pub,'rentledger-logo.png'),path.join(assets,'rentledger-logo.png'));
fs.copyFileSync(path.join(pub,'buchi-letters.png'),path.join(assets,'buchi-letters.png'));
let app=read(path.join(pub,'app.js'));
const begin=app.indexOf('function exportBackup(){'),end=app.indexOf("document.addEventListener('click',async e=>{",begin);
if(begin<0||end<0)throw Error('Workspace export hooks changed');
app=app.slice(0,begin)+`function exportBackup(){return exportLocalWorkspace()}
$('#importFile').addEventListener('change',async e=>{
 const file=e.target.files[0];e.target.value='';if(file)await restoreLocalFile(file);
});
`+app.slice(end);
write('app.js',app);
write('local.css',`.local-notice{padding:8px 16px;background:#fff1cf;color:#453512;font:600 13px/1.4 system-ui,sans-serif;text-align:center;position:relative;z-index:20}.local-notice a{color:inherit;text-decoration:underline}`);
let html=read(path.join(pub,'index.html'));
html=html.replaceAll('href="/','href="./pages/')
 .replace(/<button class="logout-header" id="headerLogout"[\s\S]*?<\/button>/,'')
 .replace(/<dialog id="usersDialog">[\s\S]*?<\/dialog>/,'')
 .replace('<div class="studio-frame">','<div class="local-notice" role="note">Browser workspace · Data stays on this device and is not secured by a sign-in. Do not enter sensitive tenant information. Export backups regularly.</div><div class="studio-frame">')
 .replace('</head>','<link rel="stylesheet" href="./pages/local.css"></head>')
 .replace(/<script src="\/platform.js">[\s\S]*?<\/script><\/body>/,
  ['billing.js','insights.js','insights-ui.js','domain.js','agreement-terms.js','agreement.js','pages-local-api.js','pages-platform.js','app.js','agreements.js','pages-share.js'].map(n=>'<script src="./pages/'+n+'"></script>').join('')+'</body>');
html=html.replaceAll('src="/','src="./pages/');
html=html.replace(/(src|href)="\.\/pages\/([^"]+)"/g,(_,attr,name)=>{
 const hash=crypto.createHash('sha256').update(fs.readFileSync(path.join(assets,name))).digest('hex').slice(0,12);
 return attr+'="./pages/'+name+'?v='+hash+'"';
});
fs.writeFileSync(path.join(output,'index.html'),html);
fs.writeFileSync(path.join(output,'.nojekyll'),'');
console.log('Built browser workspace in '+output);
