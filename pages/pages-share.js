// Static pages cannot host private agreement links. Prepare an attachment workflow.
shareAgreement=async function(){
 const a=activeAgreement;if(!a)return;
 const t=find('tenants',lease(a.leaseId)?.tenantId)||{};
 agreementBody.innerHTML=agreementTools('Share contract')+
  '<p class="sub">Print to PDF or download the contract, then attach it in your email or phone messaging app. This browser workspace cannot create private links.</p>'+
  '<div class="actions"><button class="secondary" data-agreement-download>Download contract file</button><button class="secondary" data-agreement-file-share>Share file from device</button></div>'+
  '<form id="localShareForm"><label class="field">Send using<select name="channel"><option value="email">Email</option><option value="whatsapp">WhatsApp</option><option value="sms">SMS</option></select></label>'+
  '<label class="field">Recipient<input name="recipient" value="'+esc(t.email||'')+'" required></label><p class="error" id="localShareError"></p>'+
  '<button class="primary">Prepare message draft</button> <button type="button" class="secondary" data-agreement-preview>Back to contract</button></form>'+
  '<div id="localShareResult"></div>';
 const form=document.querySelector('#localShareForm');
 form.elements.channel.addEventListener('change',()=>{form.elements.recipient.value=form.elements.channel.value==='email'?(t.email||''):(t.phone||'')});
 form.addEventListener('submit',e=>{
  e.preventDefault();const channel=form.elements.channel.value,raw=form.elements.recipient.value.trim();
  const recipient=channel==='email'?(/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(raw)?raw:null):normalizeAgreementPhone(raw);
  const error=document.querySelector('#localShareError');error.textContent='';
  if(!recipient){error.textContent='Enter a valid email or phone number.';return}
  const result=document.querySelector('#localShareResult');
  result.innerHTML='<p>Attach the downloaded contract or PDF before sending.</p><a class="primary" target="_blank" rel="noopener noreferrer">Open message draft</a>';
  result.querySelector('a').href=draftAddress(channel,recipient,'Please review the tenancy agreement. I will attach the document to this message.');
 });
};
