const statusLine=document.querySelector('#sharedStatus'),doc=document.querySelector('#sharedDocument');
function node(tag,text){const el=document.createElement(tag);el.textContent=text;return el}
async function openShared(){
 const token=location.hash.slice(1);
 if(!/^[a-f0-9]{64}$/.test(token)){statusLine.textContent='This agreement link is invalid. Ask the sender for a new link.';return}
 try{
  const r=await fetch('/api/shared-agreement/open',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),credentials:'omit',cache:'no-store'});
  if(!r.ok)throw Error('This link has expired or was revoked. Ask the sender for a new link.');
  const a=await r.json(),header=document.createElement('header');
  header.append(node('p','RENTLEDGER · KENYA'),node('h1','Residential Tenancy Agreement'),node('p','Reference '+a.id+' · Prepared '+a.createdAt.slice(0,10)));
  doc.append(header);
  a.sections.forEach(([title,text],i)=>{const section=document.createElement('section');section.append(node('h2',(i+1)+'. '+title),node('p',text));doc.append(section)});
  const section=document.createElement('section');section.append(node('h2','Execution and attestation'),node('p','Each signatory should sign in the presence of their witness.'));
  for(const s of a.signatories){
   const block=document.createElement('div');block.className='signature-block';
   block.append(node('h3',s.capacity+' · '+s.name),node('p','Signature __________________________ Date ______________'),node('p','Witness name _________________________________________'),node('p','Witness address _______________________________________'),node('p','Witness signature _____________________ Date ______________'));section.append(block);
  }
  doc.append(section);doc.hidden=false;statusLine.hidden=true;
  history.replaceState(null,'',location.pathname);
  const print=document.querySelector('#printShared');print.hidden=false;print.addEventListener('click',()=>window.print());
 }catch(err){statusLine.textContent=err.message||'Unable to open the agreement.'}
}
openShared();
