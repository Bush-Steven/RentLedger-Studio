const P=s=>document.querySelector(s);
const platformUser={id:'local-workspace',name:'Local workspace',role:'admin'};
let lastNotificationIds=null,notificationItems=[],audioContext=null,pollTimer=null;
const api=(path,options)=>LocalWorkspace.request(path,options);
const canEdit=()=>true;
function platformDecorate(){document.body.dataset.role='admin'}
const soundKey=()=> 'rentledger.local.sounds';
function soundEnabled(){try{return localStorage.getItem(soundKey())==='on'}catch{return false}}
async function playSound(kind='payment'){
 try{
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return false;
  audioContext=audioContext||new AC();if(audioContext.state==='suspended')await audioContext.resume();
  const tones={payment:[659.25,880],overdue:[523.25,392,523.25],lease:[587.33,739.99],maintenance:[440,587.33,440]}[kind]||[659.25,880];
  const t=audioContext.currentTime;
  for(const [i,f] of tones.entries()){
   const osc=audioContext.createOscillator(),gain=audioContext.createGain(),start=t+i*.16;
   osc.type='sine';osc.frequency.value=f;gain.gain.setValueAtTime(0,start);
   gain.gain.linearRampToValueAtTime(.12,start+.025);gain.gain.exponentialRampToValueAtTime(.001,start+.32);
   osc.connect(gain);gain.connect(audioContext.destination);osc.start(start);osc.stop(start+.34);
  }
  return true;
 }catch{return false}
}
function soundLabel(){P('#soundBtn').textContent=soundEnabled()?'Sounds on · Test':'Enable sounds'}
function drawNotifications(){
 P('#notificationList').innerHTML=notificationItems.map(n=>'<button class="notice '+(n.read?'':'unread')+'" data-notice="'+esc(n.id)+'"><b>'+esc(n.kind)+'</b><span>'+esc(n.message)+'</span><small>'+esc(new Date(n.time).toLocaleString())+'</small></button>').join('')||'<p class="empty">No notifications yet.</p>';
}
async function refreshNotifications(){
 const items=await api('/api/notifications'),ids=new Set(items.map(n=>n.id));
 const fresh=lastNotificationIds&&items.find(n=>!lastNotificationIds.has(n.id)&&!n.read);
 lastNotificationIds=ids;notificationItems=items;
 const count=items.filter(n=>!n.read).length;P('#unreadCount').hidden=!count;P('#unreadCount').textContent=count>99?'99+':count;
 if(fresh){if(soundEnabled())playSound(fresh.kind);toast('New workspace notification')}
 if(P('#notificationDialog').open)drawNotifications();
}
P('#notificationBtn').innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg><b id="unreadCount" hidden></b>';
P('#notificationBtn').addEventListener('click',async()=>{try{await refreshNotifications();soundLabel();drawNotifications();P('#notificationDialog').showModal()}catch(err){toast(err.message)}});
P('#soundBtn').addEventListener('click',async()=>{
 if(!soundEnabled()){if(await playSound()){try{localStorage.setItem(soundKey(),'on')}catch{}toast('Notification sounds enabled')}else toast('Audio is unavailable in this browser')}
 else{await playSound();if(confirm('Turn notification sounds off?'))localStorage.removeItem(soundKey())}
 soundLabel();
});
P('#readAllBtn').addEventListener('click',async()=>{try{await api('/api/notifications/read',{method:'POST',body:{id:'all'}});await refreshNotifications();drawNotifications()}catch(err){toast(err.message)}});
P('#notificationList').addEventListener('click',async e=>{const b=e.target.closest('[data-notice]');if(!b)return;try{await api('/api/notifications/read',{method:'POST',body:{id:b.dataset.notice}});await refreshNotifications();drawNotifications()}catch(err){toast(err.message)}});
function exportLocalWorkspace(){
 return LocalWorkspace.backup().then(backup=>{
  const blob=new Blob([JSON.stringify(backup,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='rentledger-local-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }).catch(err=>toast(err.message));
}
function exportLocalRecords(){
 return LocalWorkspace.request('/api/data').then(data=>{
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='rentledger-records-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }).catch(err=>toast(err.message));
}
P('#accountBtn').addEventListener('click',()=>{
 const previous=LocalWorkspace.previous();
 P('#accountBody').innerHTML='<p><b>Browser workspace</b></p><p class="sub">This workspace is stored only in this browser. Anyone using this browser profile can access it. Do not enter sensitive tenant data.</p>'+
  '<div class="actions"><button class="secondary" id="localExport">Export complete workspace</button><button class="secondary" id="localRecords">Export records for hosted RentLedger</button><button class="secondary" id="localImport">Restore backup</button>'+
  (previous?'<button class="secondary" id="localRecover">Recover previous browser workspace</button>':'')+'</div><p class="error" id="localError"></p>';
 P('#localExport').onclick=exportLocalWorkspace;P('#localRecords').onclick=exportLocalRecords;P('#localImport').onclick=()=>P('#importFile').click();
 if(previous)P('#localRecover').onclick=async()=>{
  if(!confirm('Replace the current browser workspace with the previous saved workspace?'))return;
  try{await LocalWorkspace.restore(previous);P('#accountDialog').close();await load();await refreshNotifications();toast('Previous workspace recovered')}catch(err){P('#localError').textContent=err.message}
 };
 P('#accountDialog').showModal();
});
async function restoreLocalFile(file){
 try{
  const payload=JSON.parse(await file.text());
  if(!confirm('Replace the current browser workspace with this backup? Export your current workspace first.'))return;
  await LocalWorkspace.restore(payload);if(P('#accountDialog').open)P('#accountDialog').close();
  await load();await refreshNotifications();toast('Workspace restored');
 }catch(err){toast('Restore failed: '+err.message)}
}
async function startPlatform(){
 try{await load();await refreshNotifications();pollTimer=setInterval(()=>refreshNotifications().catch(()=>{}),60000)}
 catch(err){P('#content').textContent='Unable to open browser storage. '+err.message}
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-close]');if(b)P('#'+b.dataset.close).close()});
