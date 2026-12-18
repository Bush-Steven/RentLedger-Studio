const agreementDialog=document.querySelector('#agreementDialog');
const agreementBody=document.querySelector('#agreementBody');
let agreementLeaseId=null;
let activeAgreement=null;
const agreementFields=[
 ['landlordName','Landlord legal name'],['landlordAddress','Landlord address for service'],
 ['landlordContact','Landlord contact details'],['landlordSigner','Landlord signatory name (if different)'],
 ['signerCapacity','Signatory capacity'],['propertyAddress','Full property address and location'],
 ['tenantServiceAddress','Tenant address for service'],['occupants','Approved occupants'],
 ['rentDue','Rent due date or schedule'],['paymentMethod','Payment method and instructions'],
 ['utilities','Utilities and service charges'],['depositTerms','Deposit handling and refund terms'],
 ['noticeTerms','Notice periods and termination terms'],['houseRules','House rules, pets and subletting'],
 ['maintenanceContact','Repairs contact'],['inventory','Inventory and condition record'],
 ['additionalSignatories','Joint tenant names, one per line'],['additionalTerms','Additional agreed terms']
];
const optionalAgreementFields=new Set(['landlordSigner','signerCapacity','occupants','additionalSignatories','additionalTerms']);
const longAgreementFields=new Set(['landlordAddress','tenantServiceAddress','propertyAddress','paymentMethod','utilities','depositTerms','noticeTerms','houseRules','inventory','additionalSignatories','additionalTerms']);
function showAgreementDialog(){
 if(!agreementDialog.open)agreementDialog.showModal();
}
function agreementTools(title){
 return '<div class="dialog-head agreement-tools"><h2>'+esc(title)+'</h2><button type="button" class="icon-button" data-agreement-close aria-label="Close agreement">×</button></div>';
}
async function agreementList(leaseId=null){
 agreementLeaseId=leaseId;showAgreementDialog();
 if(!['admin','manager'].includes(platformUser?.role)){
  agreementBody.innerHTML=agreementTools('Contracts & agreements')+'<p>Owner or manager access is required to prepare and share contracts.</p>';return;
 }
 agreementBody.innerHTML=agreementTools('Tenancy agreements')+'<p>Loading agreements…</p>';
 try{
  const rows=await api('/api/agreements'+(leaseId?'?leaseId='+encodeURIComponent(leaseId):''));
  agreementBody.innerHTML=agreementTools('Tenancy agreements')+
   '<p class="sub">Kenya residential agreements for printing and handwritten signatures.</p>'+
   '<button class="primary" data-agreement-new>Create contract</button>'+
   '<div class="agreement-list">'+(rows.map(a=>'<button class="agreement-row" data-agreement-view="'+esc(a.id)+'"><b>'+esc(a.tenantName)+' · Unit '+esc(a.unitName)+'</b><small>'+esc(a.signedDate?'Signed copy recorded '+a.signedDate:'Draft · '+a.createdAt.slice(0,10))+'</small></button>').join('')||'<p class="sub">No agreements recorded yet.</p>')+'</div>';
 }catch(err){agreementBody.innerHTML=agreementTools('Tenancy agreements')+'<p class="error">'+esc(err.message)+'</p>'}
}
function agreementEditor(){
 const leases=data.leases.filter(l=>['Active','Pending'].includes(l.status));
 if(!leases.length){agreementBody.innerHTML=agreementTools('Prepare agreement')+'<p>Create an active or pending lease first.</p><button class="secondary" data-agreement-back>Back</button>';return}
 const selected=leases.find(l=>l.id===agreementLeaseId)||leases[0];
 const tenantId=selected.tenantId;
 const defaults={...RentLedgerTerms.defaults,tenantServiceAddress:find('tenants',tenantId)?.address||'',signerCapacity:'Landlord',occupants:find('tenants',tenantId)?.name||''};
 const clauseKeys=new Set(Object.keys(RentLedgerTerms.defaults));
 function fieldHtml([key,label]){
   const value=defaults[key]||'',required=optionalAgreementFields.has(key)||clauseKeys.has(key)?'':'required';
   const input=longAgreementFields.has(key)||clauseKeys.has(key)?'<textarea name="'+key+'" rows="3" maxlength="4000" '+required+'>'+esc(value)+'</textarea>':
    '<input name="'+key+'" value="'+esc(value)+'" maxlength="4000" '+required+'>';
   return '<label class="field">'+esc(label)+input+'</label>';
 }
 agreementBody.innerHTML=agreementTools('Prepare Kenya tenancy agreement')+
  '<p class="agreement-warning">Review all terms with a Kenyan advocate before signing. Confirm applicable notice, deposit, stamping and registration requirements.</p>'+
  '<p class="sub">The contract clauses are already written. Enter the parties and property details, then review the prepared agreement.</p>'+
  '<form id="agreementForm"><label class="field">Lease<select name="leaseId" required>'+
  leases.map(l=>'<option value="'+esc(l.id)+'" '+(l.id===selected.id?'selected':'')+'>'+esc(unit(l.unitId)+' · '+tenant(l.tenantId)+' · '+l.start)+'</option>').join('')+'</select></label>'+
  agreementFields.filter(([key])=>!clauseKeys.has(key)).map(fieldHtml).join('')+
  '<details class="agreement-tools"><summary>Review or customize the written clauses</summary>'+
  agreementFields.filter(([key])=>clauseKeys.has(key)).map(fieldHtml).join('')+'</details>'+
  '<p class="error" id="agreementError" role="alert"></p><div class="dialog-actions"><button type="button" class="secondary" data-agreement-back>Cancel</button><button class="primary" type="submit">Save agreement draft</button></div></form>';
 const form=document.querySelector('#agreementForm');
 form.elements.leaseId.addEventListener('change',e=>{
  const l=leases.find(x=>x.id===e.target.value),t=l&&find('tenants',l.tenantId);
  form.elements.tenantServiceAddress.value=t?.address||'';
  form.elements.occupants.value=t?.name||'';
 });
 form.addEventListener('submit',async e=>{
  e.preventDefault();const fields=Object.fromEntries(new FormData(form)),leaseId=fields.leaseId;delete fields.leaseId;
  const button=form.querySelector('[type="submit"]');button.disabled=true;
  try{const a=await api('/api/agreements',{method:'POST',body:{leaseId,terms:fields}});agreementLeaseId=leaseId;renderAgreement(a)}
  catch(err){document.querySelector('#agreementError').textContent=err.message;button.disabled=false}
 });
}
function renderAgreement(a){
 activeAgreement=a;
 agreementBody.innerHTML=agreementTools('Agreement preview')+
  '<div class="agreement-tools actions"><button class="primary" data-agreement-share>Share by email or phone</button><button class="secondary" data-agreement-print>Print / save PDF</button><button class="secondary" data-agreement-back>Agreement list</button></div>'+
  '<article class="agreement-document"><header><p>RENTLEDGER · KENYA</p><h1>Residential Tenancy Agreement</h1><p>Reference '+esc(a.id)+' · Prepared '+esc(a.createdAt.slice(0,10))+'</p></header>'+
  a.sections.map(([title,text],i)=>'<section><h2>'+String(i+1)+'. '+esc(title)+'</h2><p>'+esc(text)+'</p></section>').join('')+
  '<section><h2>Execution and attestation</h2><p>Each signatory should sign in the presence of their witness. The witness should attest the signature they observed.</p>'+
  a.signatories.map(s=>'<div class="signature-block"><h3>'+esc(s.capacity)+' · '+esc(s.name)+'</h3><p>Signature __________________________ Date ______________</p><p>Witness name _________________________________________</p><p>Witness address _______________________________________</p><p>Witness signature _____________________ Date ______________</p></div>').join('')+
  '</section></article>'+
  '<div class="agreement-tools">'+(a.signedDate?'<p class="sub">Signed paper copy recorded on '+esc(a.signedDate)+'.</p>':
   '<form id="signedAgreementForm"><h3>Record signed paper copy</h3><label class="field">Signing date<input name="signedDate" type="date" required min="'+esc(a.createdAt.slice(0,10))+'" max="'+today()+'"></label><label><input type="checkbox" name="confirm" required> I hold the signed paper copy separately.</label><p id="signedError" class="error" role="alert"></p><button class="secondary">Record signing</button></form>')+'</div>';
 const form=document.querySelector('#signedAgreementForm');
 if(form)form.addEventListener('submit',async e=>{
  e.preventDefault();const f=new FormData(form);
  try{const updated=await api('/api/agreements/'+a.id+'/signed',{method:'POST',body:{signedDate:f.get('signedDate'),confirmSignedCopy:f.has('confirm')}});renderAgreement(updated)}
  catch(err){document.querySelector('#signedError').textContent=err.message}
 });
}
function agreementFile(a){
 const sections=a.sections.map(([title,text],i)=>'<section><h2>'+(i+1)+'. '+esc(title)+'</h2><p>'+esc(text)+'</p></section>').join('');
 const signatures=a.signatories.map(s=>'<section><h3>'+esc(s.capacity)+' · '+esc(s.name)+'</h3><p>Signature ________________________ Date __________</p><p>Witness name __________________________________</p><p>Witness address _______________________________</p><p>Witness signature _________________ Date ________</p></section>').join('');
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Tenancy Agreement</title><style>body{font:15px/1.6 Georgia,serif;color:#222;max-width:760px;margin:32px auto;padding:0 20px}p{white-space:pre-wrap;overflow-wrap:anywhere}section{break-inside:avoid}h2{font-size:20px}@media print{body{margin:0;max-width:none}}</style></head><body><h1>Residential Tenancy Agreement</h1><p>Kenya · Reference '+esc(a.id)+' · '+esc(a.createdAt.slice(0,10))+'</p>'+sections+'<h2>Execution and attestation</h2>'+signatures+'</body></html>';
 return new File([html],'RentLedger-Agreement-'+a.id+'.html',{type:'text/html;charset=utf-8'});
}
function downloadAgreement(){
 if(!activeAgreement)return;
 const file=agreementFile(activeAgreement),url=URL.createObjectURL(file),a=document.createElement('a');
 a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function shareAgreementFile(){
 if(!activeAgreement)return;
 const file=agreementFile(activeAgreement);
 if(!navigator.canShare||!navigator.canShare({files:[file]})){toast('File sharing is unavailable here. Download the file and attach it to your message.');return}
 try{await navigator.share({title:'Tenancy agreement',files:[file]})}catch(err){if(err.name!=='AbortError')toast('Unable to share the file. Download it instead.')}
}
function normalizeAgreementPhone(value){
 let p=value.replace(/[\s()-]/g,'');
 if(/^0[17]\d{8}$/.test(p))p='+254'+p.slice(1);
 if(/^254[17]\d{8}$/.test(p))p='+'+p;
 if(/^00\d+$/.test(p))p='+'+p.slice(2);
 return /^\+[1-9]\d{7,14}$/.test(p)?p:null;
}
function draftAddress(channel,recipient,message){
 if(channel==='email')return 'mailto:'+encodeURIComponent(recipient).replace('%40','@')+'?subject='+encodeURIComponent('Tenancy agreement')+'&body='+encodeURIComponent(message);
 if(channel==='whatsapp')return 'https://wa.me/'+recipient.slice(1)+'?text='+encodeURIComponent(message);
 return 'sms:'+recipient+'?body='+encodeURIComponent(message);
}
async function shareAgreement(){
 const a=activeAgreement;if(!a)return;
 agreementBody.innerHTML=agreementTools('Share contract')+'<p>Loading sharing options…</p>';
 let links=false;
 try{links=!!(await api('/api/capabilities')).agreementLinks}catch{}
 const t=find('tenants',lease(a.leaseId)?.tenantId)||{};
 agreementBody.innerHTML=agreementTools('Share contract')+
  '<p class="sub">'+(links?'Create a private, expiring link to the saved agreement. Anyone with the link can read it until it expires or is revoked.':'This preview cannot host private links. Download the contract, then attach it to an email or phone message. Use Print / save PDF if you prefer a PDF attachment.')+'</p>'+
  '<form id="agreementShareForm" class="agreement-share"><label class="field">Send using<select name="channel"><option value="email">Email</option><option value="whatsapp">WhatsApp</option><option value="sms">SMS</option></select></label>'+
  '<label class="field">Recipient<input name="recipient" value="'+esc(t.email||'')+'" autocomplete="off" required></label>'+
  (links?'<label><input type="checkbox" name="consent" required> I understand anyone with this link can view the contract for 72 hours.</label>':'<div class="actions"><button type="button" class="secondary" data-agreement-download>Download contract file</button><button type="button" class="secondary" data-agreement-file-share>Share file from device</button></div>')+
  '<p class="error" id="shareError" role="alert"></p><div class="actions"><button class="primary" type="submit">'+(links?'Create link and prepare message':'Prepare message draft')+'</button><button type="button" class="secondary" data-agreement-preview>Back to contract</button></div></form>'+
  '<div id="shareResult" class="agreement-tools"></div><div id="shareHistory" class="agreement-tools"></div>';
 const form=document.querySelector('#agreementShareForm');
 form.elements.channel.addEventListener('change',()=>{
  form.elements.recipient.value=form.elements.channel.value==='email'?(t.email||''):(t.phone||'');
 });
 form.addEventListener('submit',async e=>{
  e.preventDefault();const f=new FormData(form),channel=f.get('channel'),raw=String(f.get('recipient')).trim();
  const recipient=channel==='email'?(/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(raw)?raw:null):normalizeAgreementPhone(raw);
  const error=document.querySelector('#shareError'),result=document.querySelector('#shareResult');
  if(!recipient){error.textContent=channel==='email'?'Enter one valid email address.':'Enter a phone number with country code, or a Kenyan mobile number.';return}
  error.textContent='';const submit=form.querySelector('[type="submit"]');submit.disabled=true;
  try{
   const link=links?await api('/api/agreements/'+a.id+'/shares',{method:'POST',body:{}}):null;
   const message=link?'Please review and print the tenancy agreement: '+link.url:
    'Please review the tenancy agreement. I will attach the document to this message.';
   result.innerHTML='<div class="agreement-share"><p>'+(link?'Link expires '+esc(new Date(link.expiresAt).toLocaleString())+'.':'Attach the downloaded contract before sending.')+'</p>'+
    (link?'<label class="field">Agreement link<input id="sharedLinkValue" readonly></label>':'')+
    '<div class="actions"><a id="openDraft" class="primary" rel="noopener noreferrer" target="_blank">Open '+esc(channel==='email'?'email':channel==='sms'?'SMS':'WhatsApp')+' draft</a></div></div>';
   if(link)document.querySelector('#sharedLinkValue').value=link.url;
   document.querySelector('#openDraft').href=draftAddress(channel,recipient,message);
   if(links)await refreshShareHistory(a.id);
  }catch(err){error.textContent=err.message}finally{submit.disabled=false}
 });
 if(links)await refreshShareHistory(a.id);
}
async function refreshShareHistory(id){
 const area=document.querySelector('#shareHistory');if(!area)return;
 try{
  const shares=await api('/api/agreements/'+id+'/shares');
  const active=shares.filter(s=>!s.revoked&&Date.parse(s.expiresAt)>Date.now());
  area.innerHTML=active.length?'<div class="agreement-share"><h3>Active links</h3>'+active.map(s=>'<div class="share-history-row"><small>Expires '+esc(new Date(s.expiresAt).toLocaleString())+'</small><button class="link-button" data-revoke-share="'+esc(s.id)+'">Revoke</button></div>').join('')+'</div>':'';
 }catch(err){area.textContent=err.message}
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.hasAttribute('data-agreement-close'))return agreementDialog.close();
 if(b.hasAttribute('data-agreements'))return agreementList();
 if(b.dataset.agreement)return agreementList(b.dataset.agreement);
 if(b.hasAttribute('data-agreement-new'))return agreementEditor();
 if(b.hasAttribute('data-agreement-back'))return agreementList(agreementLeaseId);
 if(b.hasAttribute('data-agreement-print'))return window.print();
 if(b.hasAttribute('data-agreement-share'))return shareAgreement();
 if(b.hasAttribute('data-agreement-download'))return downloadAgreement();
 if(b.hasAttribute('data-agreement-file-share'))return shareAgreementFile();
 if(b.hasAttribute('data-agreement-preview')&&activeAgreement)return renderAgreement(activeAgreement);
 if(b.dataset.revokeShare&&activeAgreement){
  try{await api('/api/agreements/'+activeAgreement.id+'/shares/'+b.dataset.revokeShare+'/revoke',{method:'POST',body:{}});await refreshShareHistory(activeAgreement.id);toast('Link revoked')}
  catch(err){toast(err.message)}return;
 }
 if(b.dataset.agreementView){
  try{renderAgreement(await api('/api/agreements/'+b.dataset.agreementView))}
  catch(err){toast(err.message)}
 }
});
