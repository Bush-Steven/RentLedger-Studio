const P=s=>document.querySelector(s);
let platformUser=null,csrf='',lastNotificationIds=null,audioContext=null,pollTimer=null;
let lastActivity=0;
for(const event of ['pointerdown','keydown','touchstart'])document.addEventListener(event,e=>{
 if(!e.isTrusted||!platformUser||Date.now()-lastActivity<300000)return;
 lastActivity=Date.now();api('/api/activity',{method:'POST',body:{}}).catch(()=>{});
},{passive:true});
async function api(path,options={}){
 const headers={...(options.body!==undefined?{'Content-Type':'application/json'}:{}),...(csrf?{'X-CSRF-Token':csrf}:{})};
 const r=await fetch(path,{method:options.method||'GET',headers,credentials:'same-origin',body:options.body===undefined?undefined:JSON.stringify(options.body)});
 const value=await r.json();
 if((r.status===401||(r.status===403&&value.error==='Session expired or CSRF token invalid'))&&path!=='/api/login'&&path!=='/api/session')showLogin();
 if(!r.ok)throw Error(value.error||'Request failed');
 return value;
}
function showLogin(){
 platformUser=null;csrf='';lastNotificationIds=null;clearInterval(pollTimer);
 location.replace('/login');
}
async function signOut(button){
 if(button?.disabled)return;
 if(button)button.disabled=true;
 try{await api('/api/logout',{method:'POST',body:{}});showLogin()}
 catch(err){if(button)button.disabled=false;toast(err.message)}
}
P('#headerLogout').addEventListener('click',e=>signOut(e.currentTarget));
function canEdit(k){
 return !!platformUser&&({admin:['units','tenants','leases','payments','expenses','maintenance'],
  manager:['units','tenants','leases','payments','expenses','maintenance'],accountant:['payments','expenses'],viewer:[]}[platformUser.role]||[]).includes(k);
}
function platformDecorate(){
 document.body.dataset.role=platformUser?.role||'viewer';
 document.querySelectorAll('[data-add]').forEach(b=>b.hidden=!canEdit(b.dataset.add));
 document.querySelectorAll('[data-pay]').forEach(b=>b.hidden=!canEdit('payments'));
 if(page==='settings'&&platformUser?.role!=='admin'){
  document.querySelectorAll('#settingsForm input,#settingsForm select,#settingsForm button,[data-action="photo"],[data-action="reset-photo"],[data-action="import"],[data-action="clear"]').forEach(b=>b.disabled=true);
 }
}
async function signedIn(result){
 platformUser=result.user;csrf=result.csrf;lastActivity=Date.now();
 await load();await refreshNotifications();
 clearInterval(pollTimer);pollTimer=setInterval(()=>refreshNotifications().catch(()=>{}),60000);
}
async function startPlatform(){
 try{await signedIn(await api('/api/session'))}catch{showLogin()}
}
const soundKey=()=> 'rentledger.sound.'+(platformUser?.id||'none');
function soundEnabled(){try{return localStorage.getItem(soundKey())==='on'}catch{return false}}
async function playSound(kind='payment'){
 try{
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return false;
  audioContext=audioContext||new AC();if(audioContext.state==='suspended')await audioContext.resume();
  const t=audioContext.currentTime;
  const tones={payment:[659.25,880],overdue:[523.25,392,523.25],lease:[587.33,739.99],maintenance:[440,587.33,440]}[kind]||[659.25,880];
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
let notificationItems=[];
async function refreshNotifications(){
 if(!platformUser)return;
 const items=await api('/api/notifications'),ids=new Set(items.map(n=>n.id));
 const fresh=lastNotificationIds&&items.find(n=>!lastNotificationIds.has(n.id)&&!n.read);
 lastNotificationIds=ids;notificationItems=items;
 const count=items.filter(n=>!n.read).length;P('#unreadCount').hidden=!count;P('#unreadCount').textContent=count>99?'99+':count;
 if(fresh){if(soundEnabled())playSound(fresh.kind);toast('New workspace notification')}
 if(P('#notificationDialog').open)drawNotifications();
}
function drawNotifications(){
 P('#notificationList').innerHTML=notificationItems.map(n=>'<button class="notice '+(n.read?'':'unread')+'" data-notice="'+esc(n.id)+'"><b>'+esc(n.kind)+'</b><span>'+esc(n.message)+'</span><small>'+esc(new Date(n.time).toLocaleString())+'</small></button>').join('')||'<p class="empty">No notifications yet.</p>';
}
P('#notificationBtn').innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg><b id="unreadCount" hidden></b>';
P('#notificationBtn').addEventListener('click',async()=>{try{await refreshNotifications();soundLabel();drawNotifications();P('#notificationDialog').showModal()}catch(err){toast(err.message)}});
P('#soundBtn').addEventListener('click',async()=>{
 if(!soundEnabled()){const ok=await playSound();if(ok){localStorage.setItem(soundKey(),'on');toast('Notification sounds enabled')}else toast('Audio is unavailable in this browser')}
 else{await playSound();if(confirm('Turn notification sounds off?'))localStorage.removeItem(soundKey())}
 soundLabel();
});
P('#readAllBtn').addEventListener('click',async()=>{try{await api('/api/notifications/read',{method:'POST',body:{id:'all'}});await refreshNotifications();drawNotifications()}catch(err){toast(err.message)}});
P('#notificationList').addEventListener('click',async e=>{const b=e.target.closest('[data-notice]');if(!b)return;try{await api('/api/notifications/read',{method:'POST',body:{id:b.dataset.notice}});await refreshNotifications();drawNotifications()}catch(err){toast(err.message)}});
P('#accountBtn').addEventListener('click',()=>{
 if(!platformUser)return;
 P('#accountBody').innerHTML='<p><b>'+esc(platformUser.name)+'</b></p><p class="sub">'+esc(platformUser.email)+' · '+esc(platformUser.role)+'</p>'+
 (platformUser.role==='admin'?'<button class="secondary account-action" id="manageUsers">Manage team accounts</button>':'')+
 '<form id="passwordForm"><h3>Change password</h3><label class="field">Current password<input name="current" type="password" autocomplete="current-password" required></label><label class="field">New password<input name="password" type="password" minlength="12" autocomplete="new-password" required></label><button class="secondary">Update password</button></form><p class="error" id="accountError"></p><button class="danger account-action" id="logoutBtn">Sign out</button>';
 P('#passwordForm').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target);try{await api('/api/password',{method:'POST',body:{current:f.get('current'),password:f.get('password')}});location.reload()}catch(err){P('#accountError').textContent=err.message}});
 P('#logoutBtn').addEventListener('click',e=>signOut(e.currentTarget));
 if(P('#manageUsers'))P('#manageUsers').addEventListener('click',async()=>{P('#accountDialog').close();P('#usersDialog').showModal();await listTeam()});
 P('#accountDialog').showModal();
});
async function listTeam(){
 try{
  const users=await api('/api/users');
  P('#usersList').innerHTML='<h3>Existing accounts</h3>'+users.map(u=>'<form class="team-row" data-user="'+esc(u.id)+'"><b>'+esc(u.name)+'</b><small>'+esc(u.email)+'</small>'+
   '<label class="field">Role<select name="role">'+['admin','manager','accountant','viewer'].map(r=>'<option '+(r===u.role?'selected':'')+'>'+r+'</option>').join('')+'</select></label>'+
   '<label><input type="checkbox" name="enabled" '+(u.enabled?'checked':'')+'> Enabled</label>'+
   '<label class="field">Reset password (optional)<input name="password" type="password" minlength="12" autocomplete="new-password"></label><button class="secondary">Save account</button></form>').join('');
 }catch(err){P('#userError').textContent=err.message}
}
P('#createUserForm').addEventListener('submit',async e=>{
 e.preventDefault();const f=Object.fromEntries(new FormData(e.target));P('#userError').textContent='';
 try{await api('/api/users',{method:'POST',body:f});e.target.reset();await listTeam();toast('Account created')}catch(err){P('#userError').textContent=err.message}
});
P('#usersList').addEventListener('submit',async e=>{
 const form=e.target.closest('[data-user]');if(!form)return;e.preventDefault();const f=new FormData(form),patch={role:f.get('role'),enabled:f.has('enabled')};
 if(f.get('password'))patch.password=f.get('password');
 try{await api('/api/users/'+form.dataset.user,{method:'PATCH',body:patch});P('#userError').textContent='';await listTeam();toast('Account updated')}
 catch(err){P('#userError').textContent=err.message}
});
document.addEventListener('click',e=>{const b=e.target.closest('[data-close]');if(b)P('#'+b.dataset.close).close()});
