const agreementDialog=document.querySelector('#agreementDialog');
const agreementBody=document.querySelector('#agreementBody');
let agreementLeaseId=null;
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
 agreementBody.innerHTML=agreementTools('Tenancy agreements')+'<p>Loading agreements…</p>';
 try{
  const rows=await api('/api/agreements'+(leaseId?'?leaseId='+encodeURIComponent(leaseId):''));
  agreementBody.innerHTML=agreementTools('Tenancy agreements')+
   '<p class="sub">Kenya residential agreements for printing and handwritten signatures.</p>'+
   '<button class="primary" data-agreement-new>Prepare agreement</button>'+
   '<div class="agreement-list">'+(rows.map(a=>'<button class="agreement-row" data-agreement-view="'+esc(a.id)+'"><b>'+esc(a.tenantName)+' · Unit '+esc(a.unitName)+'</b><small>'+esc(a.signedDate?'Signed copy recorded '+a.signedDate:'Draft · '+a.createdAt.slice(0,10))+'</small></button>').join('')||'<p class="sub">No agreements recorded yet.</p>')+'</div>';
 }catch(err){agreementBody.innerHTML=agreementTools('Tenancy agreements')+'<p class="error">'+esc(err.message)+'</p>'}
}
function agreementEditor(){
 const leases=data.leases.filter(l=>['Active','Pending'].includes(l.status));
 if(!leases.length){agreementBody.innerHTML=agreementTools('Prepare agreement')+'<p>Create an active or pending lease first.</p><button class="secondary" data-agreement-back>Back</button>';return}
 const selected=leases.find(l=>l.id===agreementLeaseId)||leases[0];
 const tenantId=selected.tenantId;
 const defaults={tenantServiceAddress:find('tenants',tenantId)?.address||'',signerCapacity:'Landlord',rentDue:'',occupants:find('tenants',tenantId)?.name||''};
 agreementBody.innerHTML=agreementTools('Prepare Kenya tenancy agreement')+
  '<p class="agreement-warning">Review all terms with a Kenyan advocate before signing. Confirm applicable notice, deposit, stamping and registration requirements.</p>'+
  '<form id="agreementForm"><label class="field">Lease<select name="leaseId" required>'+
  leases.map(l=>'<option value="'+esc(l.id)+'" '+(l.id===selected.id?'selected':'')+'>'+esc(unit(l.unitId)+' · '+tenant(l.tenantId)+' · '+l.start)+'</option>').join('')+'</select></label>'+
  agreementFields.map(([key,label])=>{
   const value=defaults[key]||'',required=optionalAgreementFields.has(key)?'':'required';
   const input=longAgreementFields.has(key)?'<textarea name="'+key+'" rows="3" maxlength="4000" '+required+'>'+esc(value)+'</textarea>':
    '<input name="'+key+'" value="'+esc(value)+'" maxlength="4000" '+required+'>';
   return '<label class="field">'+esc(label)+input+'</label>';
  }).join('')+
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
 agreementBody.innerHTML=agreementTools('Agreement preview')+
  '<div class="agreement-tools actions"><button class="primary" data-agreement-print>Print / save PDF</button><button class="secondary" data-agreement-back>Agreement list</button></div>'+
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
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.hasAttribute('data-agreement-close'))return agreementDialog.close();
 if(b.hasAttribute('data-agreements'))return agreementList();
 if(b.dataset.agreement)return agreementList(b.dataset.agreement);
 if(b.hasAttribute('data-agreement-new'))return agreementEditor();
 if(b.hasAttribute('data-agreement-back'))return agreementList(agreementLeaseId);
 if(b.hasAttribute('data-agreement-print'))return window.print();
 if(b.dataset.agreementView){
  try{renderAgreement(await api('/api/agreements/'+b.dataset.agreementView))}
  catch(err){toast(err.message)}
 }
});
