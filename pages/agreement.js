// The wording is a configurable draft. Local legal review is required before use.
const rentLedgerTerms=typeof module!=='undefined'?require('./public/agreement-terms'):globalThis.RentLedgerTerms;
function createAgreement(data,leaseId,terms,actor){
 const lease=data.leases.find(x=>x.id===leaseId);
 if(!lease)throw Object.assign(Error('Lease not found'),{status:404});
 const unit=data.units.find(x=>x.id===lease.unitId),tenant=data.tenants.find(x=>x.id===lease.tenantId);
 if(!unit||!tenant)throw Object.assign(Error('Lease details are incomplete'),{status:400});
 const required=['landlordName','landlordAddress','landlordContact','tenantServiceAddress','propertyAddress'];
 const defaults=rentLedgerTerms.defaults;
 const t={};
 for(const key of [...required,...Object.keys(defaults),'additionalTerms','occupants','landlordSigner','signerCapacity','additionalSignatories']){
  const value=terms?.[key];
  if(value!==undefined&&typeof value!=='string')throw Object.assign(Error('Invalid agreement field: '+key),{status:400});
  t[key]=(value||'').trim()||defaults[key]||'';
  if(t[key].length>4000||(required.includes(key)&&!t[key]))throw Object.assign(Error('Complete agreement field: '+key),{status:400});
 }
 if(!['Active','Pending'].includes(lease.status))throw Object.assign(Error('Choose an active or pending lease'),{status:400});
 const money=n=>new Intl.NumberFormat('en',{style:'currency',currency:data.settings.currency}).format(n);
 const sections=[
  ['Parties and premises',t.landlordName+' (landlord) agrees to rent unit '+unit.name+' at '+t.propertyAddress+' to '+tenant.name+' (tenant). Landlord address for service: '+t.landlordAddress+'. Landlord contact: '+t.landlordContact+'. Tenant address for service: '+t.tenantServiceAddress+'. The premises are for residential use. Approved occupants: '+(t.occupants||tenant.name)+'.'+(tenant.occupantCount?' Declared household size: '+tenant.occupantCount+'.':'')],
  ['Term','The agreed term begins '+lease.start+' and ends '+lease.end+'. The landlord will make the premises available for residential occupation at the start of the term. Any extension or change should be recorded in writing, subject to applicable law.'],
  ['Rent and payment','Monthly rent is '+money(lease.rent)+'. Payment is due '+t.rentDue+'. '+(lease.billingPolicy==='daily-prorated-v1'?'For a partial first or final month, rent is proportional to the days of the tenancy in that calendar month.':'The full monthly rent applies to each calendar month touched by the tenancy.')+' Pay using '+t.paymentMethod+'. The landlord will provide a record of payments received. Any lawful change to rent must follow applicable notice requirements.'],
  ['Security deposit','The agreed security deposit is '+money(lease.deposit)+'. '+t.depositTerms+' Any deductions must be lawful and supported by an itemized account. The balance is returned according to applicable law and the agreed terms.'],
  ['Utilities and services',t.utilities],
  ['Landlord responsibilities','The landlord will respect the tenant’s peaceful enjoyment of the premises, maintain structural elements and common areas as required by law, and arrange necessary repairs for which the landlord is responsible. Entry requires a lawful purpose and reasonable prior notice, except where an emergency or law permits otherwise. Report repairs to '+t.maintenanceContact+'.'],
  ['Tenant responsibilities','The tenant will pay rent as agreed, keep the interior reasonably clean, take reasonable care of fixtures and report defects or hazards promptly. The tenant will avoid unlawful use and unreasonable disturbance. The tenant is responsible for damage caused by the tenant or their guests beyond fair wear and tear, subject to applicable law. The tenant will return the keys and leave the premises reasonably clean on lawful handover.'],
  ['House rules and alterations',t.houseRules+' Alterations require prior written agreement where lawful.'],
  ['Privacy and records','The parties will use personal information only as reasonably necessary to administer the tenancy or meet legal obligations, and will handle it in accordance with applicable Kenyan data protection law.'],
  ['Breach and remedies','If a party breaches this agreement, the other may seek remedies available under applicable law. Any recovery of possession must follow lawful procedures. The landlord must not use unlawful lockouts or interruption of services to recover possession.'],
  ['Condition and handover','The parties will review the following inventory and condition record at handover. '+t.inventory+' Both parties should retain a dated copy and note any disagreements.'],
  ['Notices, ending and disputes',t.noticeTerms+' Notices and termination must comply with applicable law. The parties should first try to resolve disputes by discussion, while retaining access to the lawful dispute resolution process.'],
  ['Applicable law and changes','This agreement is governed by the laws of Kenya. Applicable mandatory rights and obligations remain in force, including applicable provisions of the Land Act. If a term conflicts with mandatory law, that law prevails. Changes should be documented and agreed by both parties.'],
  ...(t.additionalTerms?[['Additional agreed terms',t.additionalTerms]]:[]),
  ['Acknowledgment','By signing, each party confirms they have read this agreement, had an opportunity to ask questions and agree to the terms. Each party should receive a complete copy.']
 ];
 const joint=t.additionalSignatories.split('\n').map(x=>x.trim()).filter(Boolean);
 if(joint.length>10||joint.some(x=>x.length>120))throw Object.assign(Error('Enter up to 10 joint tenant names, each at most 120 characters'),{status:400});
 const signatories=[{name:t.landlordSigner||t.landlordName,capacity:t.signerCapacity||'Landlord'},{name:tenant.name,capacity:'Tenant'},
  ...joint.map(name=>({name,capacity:'Joint tenant'}))];
 return {id:globalThis.crypto.randomUUID(),leaseId:lease.id,createdAt:new Date().toISOString(),createdBy:actor.id,landlordName:t.landlordName,tenantName:tenant.name,unitName:unit.name,jurisdiction:'Kenya',sections,signatories};
}
if(typeof module!=='undefined')module.exports={createAgreement};
else globalThis.RentLedgerAgreement={createAgreement};
