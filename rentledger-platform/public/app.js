const $=s=>document.querySelector(s);
const icons={
 overview:'<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
 units:'<path d="M3 21h18M5 21V5l9-3v19M14 8h5v13M8 8h3M8 12h3M8 16h3M16 12h1M16 16h1"/>',
 tenants:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5"/>',
 leases:'<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7"/>',
 payments:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h4"/>',
 expenses:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
 maintenance:'<path d="M14 6a5 5 0 0 0-6 6L3 17l4 4 5-5a5 5 0 0 0 6-6l-4 3-3-3z"/>',
 settings:'<path d="M12 3l2 3 4-1 1 4 3 3-3 2-1 4-4-1-2 4-2-4-4 1-1-4-3-2 3-3 1-4 4 1z"/><circle cx="12" cy="12" r="3"/>',
 money:'<circle cx="12" cy="12" r="9"/><path d="M15 8h-4a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H9M12 6v12"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 chart:'<path d="M3 20h18M6 16v-5M12 16V5M18 16V8"/>'
};
function icon(k){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(icons[k]||icons.overview)+'</svg>'}
icons.ledger=icons.chart;icons.activity=icons.clock;icons.analytics=icons.chart;
icons.search='<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>';
const pages={overview:'Overview',analytics:'Analytics',units:'Units',tenants:'Tenants',leases:'Leases',ledger:'Rent ledger',payments:'Payments',expenses:'Expenses',maintenance:'Maintenance',activity:'Activity log',settings:'Settings'};
let data, page='overview', editing=null, query='', filter='';
let ledgerMonth='';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const localDate=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const today=()=>localDate(new Date());
const money=n=>new Intl.NumberFormat('en-KE',{style:'currency',currency:data.settings.currency,minimumFractionDigits:0,maximumFractionDigits:2}).format(n||0);
const fmt=s=>s?new Date(s+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'—';
const find=(k,id)=>data[k].find(x=>x.id===id);
const unit=id=>find('units',id)?.name||'—';
const tenant=id=>find('tenants',id)?.name||'—';
const lease=id=>find('leases',id);
const sum=(a,k)=>a.reduce((n,x)=>n+Number(x[k]||0),0);
const status=u=>data.leases.some(l=>l.unitId===u.id&&l.status==='Active')?'Occupied':u.status==='Maintenance'?'Maintenance':'Vacant';
function toast(s){$('#toast').textContent=s;$('#toast').style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').style.display='none',3200)}
async function load(){data=await api('/api/data');render()}
async function save(next){
 data=await api('/api/data',{method:'PUT',body:next});render();
}
function navigate(p){page=p;query='';filter='';render();window.scrollTo(0,0)}
function render(){
 document.body.dataset.view=page;
 const photo=data.settings.heroImage;
 if(photo&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo))document.documentElement.style.setProperty('--property-photo','url("'+photo+'")');
 else document.documentElement.style.removeProperty('--property-photo');
 $('#searchBtn').innerHTML=icon('search');
 const top=['overview','units','tenants','leases','ledger'];
 $('#navigation').innerHTML=top.map(k=>'<button class="top-link '+(page===k||k==='ledger'&&['payments','expenses'].includes(page)?'active':'')+'" data-page="'+k+'">'+(k==='ledger'?'Finance':pages[k])+'</button>').join('');
 const rail=['overview','units','tenants','leases','maintenance'];
 $('#rail').innerHTML=rail.map(k=>'<button class="rail-link '+(page===k?'active':'')+'" data-page="'+k+'" title="'+pages[k]+'" aria-label="'+pages[k]+'">'+icon(k)+'</button>').join('')+
 '<button class="rail-photo" data-page="settings" title="Property settings" aria-label="Property settings"></button>'+
 '<button class="rail-link" data-agreements title="Contracts and agreements" aria-label="Contracts and agreements">'+icon('leases')+'</button><span class="rail-caption">Contracts</span>'+
 '<button class="rail-link rail-end '+(page==='ledger'?'active':'')+'" data-page="ledger" title="Rent ledger" aria-label="Rent ledger">'+icon('ledger')+'</button><span class="rail-caption">Rent ledger</span>';
 if(page==='overview') dashboard();else if(page==='analytics') legacyDashboard();else if(page==='settings') settings();else if(page==='ledger') ledger();else if(page==='activity') activity();else records();
 if(['ledger','payments','expenses'].includes(page)){
  $('#content').insertAdjacentHTML('afterbegin','<div class="section-tabs">'+['ledger','payments','expenses'].map(k=>'<button data-page="'+k+'" class="'+(page===k?'active':'')+'">'+pages[k]+'</button>').join('')+'</div>');
 }
 platformDecorate();
}
function metric(label,value,note,i){return '<div class="metric"><div class="metric-top">'+label+'<span class="metric-icon">'+icon(i)+'</span></div><div class="metric-value">'+esc(value)+'</div><div class="metric-note">'+esc(note)+'</div></div>'}
function badge(s){const c=['Occupied','Active','Resolved','Paid'].includes(s)?'green':['Maintenance','Open','Pending','In progress','Vacant'].includes(s)?'amber':'';return '<span class="badge '+c+'">'+esc(s)+'</span>'}
function head(eyebrow,title,sub,action=''){return '<div class="page-head"><div><div class="eyebrow">'+eyebrow+'</div><h1>'+title+'</h1><p class="sub">'+sub+'</p></div>'+action+'</div>'}
let featuredIndex=0;
function dashboard(){
 const month=today().slice(0,7),active=data.leases.filter(l=>l.status==='Active');
 const occupied=data.units.filter(u=>status(u)==='Occupied').length;
 const collected=sum(data.payments.filter(p=>p.date.startsWith(month)&&(!p.kind||p.kind==='Rent')),'amount');
 const due=data.leases.filter(l=>l.status!=='Pending').reduce((n,l)=>n+balance(l,month).outstanding,0);
 const features=[
  {tag:'PROPERTY PROFILE',title:data.settings.name,description:'Your property workspace and settings.',page:'settings',action:'Property settings',icon:'units'},
  {tag:'UNIT INVENTORY',title:'Unit portfolio',description:data.units.length+' units across your property.',page:'units',action:'Explore units',icon:'units'},
  {tag:'TENANT DIRECTORY',title:'Tenant records',description:data.tenants.length+' tenant profiles in your workspace.',page:'tenants',action:'View tenants',icon:'tenants'},
  {tag:'LEASE REGISTER',title:'Lease agreements',description:active.length+' active rental agreements.',page:'leases',action:'View leases',icon:'leases'},
  {tag:'RENT COLLECTION',title:'Rent ledger',description:'Review charges, receipts and balances.',page:'ledger',action:'View ledger',icon:'ledger'},
  {tag:'PROPERTY CARE',title:'Maintenance',description:data.maintenance.filter(m=>m.status!=='Resolved').length+' open maintenance requests.',page:'maintenance',action:'View requests',icon:'maintenance'}
 ];
 const f=features[featuredIndex];
 const stat=(i,label,value)=>'<div class="hero-stat"><span>'+icon(i)+'</span><strong>'+esc(value)+'</strong><small>'+label+'</small></div>';
 $('#content').innerHTML='<section class="hero-copy"><p class="hero-kicker">PROPERTY MANAGEMENT <i></i> RENTAL WORKSPACE</p>'+
 '<h1>Property<br>at a <em>Glance</em></h1><p class="hero-description">A clear view of your rentals, tenants and finances. Manage your property from one workspace.</p>'+
 '<div class="hero-actions"><button class="dark-pill" data-page="units">Explore units <span>→</span></button><button class="watch-link" data-page="analytics"><i>'+icon('chart')+'</i> View analytics</button><button class="watch-link" data-agreements><i>'+icon('leases')+'</i> Contracts &amp; agreements</button></div></section>'+
 '<div class="hero-meta">RENTAL<br>PORTFOLIO<br>OVERVIEW</div>'+
 '<section class="hero-bottom">'+
 '<div class="featured-card"><div class="feature-photo"><span>'+icon(f.icon)+'</span></div><div class="feature-body"><div class="feature-top"><small>'+f.tag+'</small><small>'+String(featuredIndex+1).padStart(2,'0')+' / 06</small></div>'+
 '<strong>'+esc(f.title)+'</strong><p>'+esc(f.description)+'</p><button class="feature-link" data-page="'+f.page+'">'+f.action+' →</button>'+
 '<div class="feature-controls"><button data-slide="-1" aria-label="Previous feature">←</button><button data-slide="1" aria-label="Next feature">→</button></div></div></div>'+
 '<div class="stat-card">'+stat('units','Occupied',occupied+' / '+data.units.length)+stat('money','Rent collected',money(collected))+stat('clock','Outstanding',money(due))+'</div>'+
 '<button class="manage-card" data-add="payments"><span class="manage-icon">'+icon('payments')+'</span><i>↗</i><strong>Record a<br>Payment</strong><small>Add a rent receipt or deposit.</small></button></section>';
}
function legacyDashboard(){
 const now=new Date(), month=localDate(now).slice(0,7), active=data.leases.filter(l=>l.status==='Active');
 const current=data.payments.filter(p=>p.date.startsWith(month)&&(!p.kind||p.kind==='Rent'));
 const expected=sum(active,'rent'), collected=sum(current,'amount');
 const due=data.leases.filter(l=>l.status!=='Pending').reduce((n,l)=>n+balance(l,month).outstanding,0);
 const occupied=data.units.filter(u=>status(u)==='Occupied').length, vacant=data.units.filter(u=>status(u)==='Vacant').length, repair=data.units.length-occupied-vacant;
 const percent=data.units.length?Math.round(occupied/data.units.length*100):0;
 const months=Array.from({length:6},(_,i)=>{const d=new Date(now.getFullYear(),now.getMonth()-5+i,1);const key=localDate(d).slice(0,7);return {label:d.toLocaleDateString('en',{month:'short'}),income:sum(data.payments.filter(p=>p.date.startsWith(key)&&(!p.kind||p.kind==='Rent')),'amount'),expense:sum(data.expenses.filter(p=>p.date.startsWith(key)),'amount')}});
 const max=Math.max(1,...months.flatMap(m=>[m.income,m.expense]));
 const bars=months.map(m=>'<div class="bar-group"><div class="bar-pair"><div class="bar" style="height:'+m.income/max*100+'%" title="Income '+esc(money(m.income))+'"></div><div class="bar exp" style="height:'+m.expense/max*100+'%" title="Expenses '+esc(money(m.expense))+'"></div></div><div class="bar-label">'+m.label+'</div></div>').join('');
 const p1=data.units.length?occupied/data.units.length*100:0,p2=data.units.length?(occupied+vacant)/data.units.length*100:0;
 const rows=data.units.slice(0,6).map(u=>{const l=active.find(l=>l.unitId===u.id);return [esc(u.name),esc(u.type),l?esc(tenant(l.tenantId)):'—',esc(money(l?l.rent:u.rent)),badge(status(u))]});
 $('#content').innerHTML=head('Property overview',esc(data.settings.name),'Your rental portfolio at a glance.','<button class="primary" data-add="payments">+ Record payment</button>')+
 '<section class="metrics">'+metric('Occupancy',percent+'%',occupied+' of '+data.units.length+' units occupied','units')+metric('Rent collected',money(collected),'Received this month','money')+metric('Rent outstanding',money(due),'Cumulative through this month','clock')+metric('Monthly rent roll',money(expected),'Across '+active.length+' active leases','chart')+'</section>'+
 '<section class="charts"><div class="card"><div class="card-head"><div><h2>Operating cash flow</h2><p>Rent receipts and expenses · last 6 months</p></div></div><div class="bar-chart">'+bars+'</div><div class="legend"><span><i class="dot"></i>Rent</span><span><i class="dot exp"></i>Expenses</span></div></div>'+
 '<div class="card"><div class="card-head"><div><h2>Unit occupancy</h2><p>Current portfolio status</p></div></div><div class="donut-wrap"><div class="donut" style="background:conic-gradient(#087c71 0% '+p1+'%,#a5b9c0 '+p1+'% '+p2+'%,#e6ad56 '+p2+'% 100%)"><div class="donut-center"><strong>'+percent+'%</strong><small>Occupied</small></div></div><div class="donut-legend"><div><span><i class="dot"></i>Occupied</span><b>'+occupied+'</b></div><div><span><i class="dot exp"></i>Vacant</span><b>'+vacant+'</b></div><div><span><i class="dot" style="background:#e6ad56"></i>Maintenance</span><b>'+repair+'</b></div></div></div></div></section>'+
 '<section class="card table-card"><div class="card-head"><div><h2>Unit snapshot</h2><p>Rental status and current occupants</p></div><button class="link-button" data-page="units">View all →</button></div>'+table(['Unit','Type','Tenant','Monthly rent','Status'],rows)+'</section>';
}
function table(headers,rows){return '<div class="table-wrap"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+(rows.length?'':'<div class="empty">No records to display.</div>')}
function statement(id){
 const l=lease(id);if(!l)return;
 const month=ledgerMonth||today().slice(0,7),b=balance(l,month);
 const payments=data.payments.filter(p=>p.leaseId===id&&p.date.slice(0,7)<=month).slice().sort((a,b)=>a.date.localeCompare(b.date));
 const deposits=sum(payments.filter(p=>p.kind==='Deposit'),'amount')-sum(payments.filter(p=>p.kind==='Deposit refund'),'amount');
 const rows=payments.map(p=>[fmt(p.date),esc(p.kind||'Rent'),esc(!p.kind||p.kind==='Rent'?(p.period||p.date.slice(0,7)):'—'),esc(money(p.amount)),esc(p.reference||'—')]);
 $('#statementBody').innerHTML='<p><b>'+esc(tenant(l.tenantId))+'</b> · Unit '+esc(unit(l.unitId))+'</p><p class="sub">Through '+esc(month)+' · Lease '+fmt(l.start)+' – '+fmt(l.end)+'</p>'+
 '<div class="statement-summary"><div><small>Monthly rent</small><b>'+esc(money(l.rent))+'</b></div><div><small>Outstanding</small><b>'+esc(money(b.outstanding))+'</b></div><div><small>Agreed deposit</small><b>'+esc(money(l.deposit))+'</b></div><div><small>Deposit held</small><b>'+esc(money(deposits))+'</b></div></div>'+
 '<h2>Receipt history</h2>'+table(['Date','Type','Billing month','Amount','Reference'],rows);
 $('#statement').showModal();
}
function activity(){
 const entries=Array.isArray(data.audit)?data.audit:[];
 const rows=entries.map(a=>[esc(new Date(a.time).toLocaleString()),esc(a.actor||'System'),esc(pages[a.collection]||a.collection),esc(a.action),
  '<details><summary>View changes</summary><pre>'+esc(JSON.stringify({before:a.before,after:a.after},null,2))+'</pre></details>']);
 $('#content').innerHTML=head('Workspace history','Activity log','Review changes made to property records and settings.')+
 '<section class="card table-card">'+table(['Time','Operator','Record type','Action','Details'],rows)+'</section>';
}
function balance(l,month){
 if(l.status==='Pending'||l.start.slice(0,7)>month)return {charge:0,paid:0,outstanding:0,credit:0};
 const first=l.start.slice(0,7),last=l.end.slice(0,7)<month?l.end.slice(0,7):month;
 const receipts=data.payments.filter(p=>p.leaseId===l.id&&(!p.kind||p.kind==='Rent')&&p.date.slice(0,7)<=month);
 const byPeriod=new Map();
 for(const p of receipts){const period=p.period||p.date.slice(0,7);if(period>=first&&period<=last)byPeriod.set(period,(byPeriod.get(period)||0)+p.amount)}
 let applied=0,credit=0;
 for(const [period,amount] of byPeriod){const due=RentLedgerBilling.monthlyCharge(l,period);applied+=Math.min(amount,due);credit+=Math.max(0,amount-due)}
 return {charge:RentLedgerBilling.monthlyCharge(l,month),paid:byPeriod.get(month)||0,outstanding:Math.max(0,RentLedgerBilling.round(RentLedgerBilling.chargeThrough(l,month)-applied)),credit:RentLedgerBilling.round(credit)};
}
function ledger(){
 const month=ledgerMonth||today().slice(0,7);
 const entries=data.leases.filter(l=>l.status!=='Pending').map(l=>({l,b:balance(l,month)})).filter(x=>x.b.charge||x.b.outstanding||x.b.credit||x.b.paid);
 const total=k=>entries.reduce((n,x)=>n+x.b[k],0);
 const rows=entries.map(({l,b})=>[esc(unit(l.unitId)),esc(tenant(l.tenantId)),esc(money(b.charge)),esc(money(b.paid)),esc(money(b.outstanding)),esc(money(b.credit)),'<button class="link-button" data-statement="'+esc(l.id)+'">Statement</button> <button class="link-button" data-pay="'+esc(l.id)+'">Record payment</button>']);
 $('#content').innerHTML=head('Property records','Rent ledger','Monthly charges and payments by lease.')+
 '<div class="metrics">'+metric('Monthly charges',money(total('charge')),month,'leases')+metric('Allocated payments',money(total('paid')),month,'money')+metric('Outstanding',money(total('outstanding')),'Cumulative through selected month','clock')+metric('Overpayments',money(total('credit')),'Unapplied to other months','chart')+'</div>'+
 '<section class="card table-card"><div class="toolbar"><label>Billing month <input id="ledgerMonth" type="month" value="'+month+'"></label></div>'+table(['Unit','Tenant','Charge','Paid for month','Cumulative due','Overpaid',''],rows)+'</section>'+
 '<p class="sub" style="margin-top:14px">New leases use daily proration for partial months. Older leases retain their original full-month billing. Payments are allocated to their selected billing month. Credits remain in that month until you edit the allocation.</p>';
 $('#ledgerMonth').addEventListener('change',e=>{if(e.target.value){ledgerMonth=e.target.value;ledger()}});
}
const columns={units:['Unit','Type','Monthly rent','Status'],tenants:['Name','Phone','Email','Residents','Vehicles','Emergency contact','ID verification'],leases:['Unit','Tenant','Start','End','Rent','Status'],payments:['Date','Unit','Tenant','Type','Billing month','Amount','Method','Reference'],expenses:['Date','Description','Category','Amount'],maintenance:['Unit','Issue','Service type','Repairer','Amount charged','Priority','Date','Status']};
function cells(k,x){
 switch(k){
 case 'units':return ['<b>'+esc(x.name)+'</b>',esc(x.type),esc(money(x.rent)),badge(status(x))];
 case 'tenants':return ['<b>'+esc(x.name)+'</b>',esc(x.phone||'—'),esc(x.email||'—'),esc(x.occupantCount??'—'),
  esc(x.vehicleCount??'—')+(x.vehicles?.length?'<small class="tenant-plates">'+x.vehicles.map(v=>esc(v.registration)).join(', ')+'</small>':''),
  esc(x.emergencyName||'—'),badge(x.verification||'Not verified')];
 case 'leases':return [esc(unit(x.unitId)),esc(tenant(x.tenantId)),fmt(x.start),fmt(x.end),esc(money(x.rent)),badge(x.status)];
 case 'payments':{const l=lease(x.leaseId);return [fmt(x.date),esc(l?unit(l.unitId):'—'),esc(l?tenant(l.tenantId):'—'),esc(x.kind||'Rent'),esc((!x.kind||x.kind==='Rent')?(x.period||x.date.slice(0,7)):'—'),esc(money(x.amount)),esc(x.method||'—'),esc(x.reference||'—')]}
 case 'expenses':return [fmt(x.date),esc(x.description),esc(x.category),esc(money(x.amount))];
case 'maintenance':return [esc(unit(x.unitId)),esc(x.description),esc(x.serviceType||'—'),
 esc(x.technicianName||'—')+(x.technicianCompany?'<small class="tenant-plates">'+esc(x.technicianCompany)+'</small>':''),
 x.repairCost===undefined?'—':esc(money(x.repairCost)),esc(x.priority),fmt(x.date),badge(x.status)];
 }
}
function records(){
 const singular={units:'unit',tenants:'tenant',leases:'lease',payments:'payment',expenses:'expense',maintenance:'request'}[page];
 const descriptions={units:'Manage apartments and their rental status.',tenants:'Keep contact details for your tenants.',leases:'Track agreements, deposits and lease dates.',payments:'Track rent receipts and payment references.',expenses:'Record property operating costs.',maintenance:'Track repairs and their progress.'};
 $('#content').innerHTML=head('Property records',pages[page],descriptions[page],'<button class="primary" data-add="'+page+'">+ Add '+singular+'</button>')+
 (page==='leases'?'<section class="contract-callout"><div><strong>Contracts &amp; agreements</strong><p>Prepare, print and share tenancy contracts with tenants.</p></div><button class="primary" data-agreements>Open contracts</button></section>':'')+
 '<section class="card table-card"><div class="toolbar"><input id="search" placeholder="Search records…" aria-label="Search records" value="'+esc(query)+'">'+
 (['units','leases','maintenance'].includes(page)?'<select id="filter" aria-label="Filter status"><option value="">All statuses</option>'+({units:['Occupied','Vacant','Maintenance'],leases:['Active','Pending','Ended'],maintenance:['Open','In progress','Resolved']}[page]).map(s=>'<option '+(s===filter?'selected':'')+'>'+s+'</option>').join('')+'</select>':'')+
 '</div><div id="recordTable"></div></section>';
 $('#search').addEventListener('input',e=>{query=e.target.value;drawRows()});
 if($('#filter'))$('#filter').addEventListener('change',e=>{filter=e.target.value;drawRows()});
 drawRows();
}
function drawRows(){
 let rows=data[page].filter(x=>(!filter||(page==='units'?status(x):x.status)===filter)&&cells(page,x).join(' ').replace(/<[^>]*>/g,'').toLowerCase().includes(query.toLowerCase()));
 if(['payments','expenses','maintenance'].includes(page))rows=rows.slice().sort((a,b)=>b.date.localeCompare(a.date));
 $('#recordTable').innerHTML=table([...columns[page],''],rows.map(x=>[...cells(page,x),(page==='leases'?'<button class="link-button" data-statement="'+esc(x.id)+'">Statement</button> '+(['admin','manager'].includes(platformUser?.role)?'<button class="link-button" data-agreement="'+esc(x.id)+'">Contract</button> ':''):'')+(canEdit(page)?'<button class="link-button" data-edit="'+esc(x.id)+'">Edit</button> <button class="link-button" data-delete="'+esc(x.id)+'">Delete</button>':'')]));
}
const field=(key,label,type='text',extra={})=>({key,label,type,...extra});
const choices=(key,label,options)=>field(key,label,'select',{options});
const ref=(key,label,collection,format)=>field(key,label,'select',{ref:collection,format});
const schemas={
 units:[field('name','Unit number or name'),field('type','Unit type'),field('rent','Monthly rent','number'),choices('status','Availability when unleased',['Vacant','Maintenance'])],
 tenants:[
  field('name','Full legal name'),
  field('phone','Primary phone number','tel',{optional:true,requiredNew:true}),
  field('email','Email address','email',{optional:true}),
  field('address','Current residential address','text',{optional:true,requiredNew:true}),
  field('occupantCount','Total residents including the tenant','number',{optional:true,min:1,max:100,step:1}),
  field('vehicleCount','Number of vehicles used by the household','number',{optional:true,min:0,max:20,step:1}),
  choices('contactPreference','Preferred contact method',['Phone','SMS','WhatsApp','Email']),
  choices('documentType','ID document type',['Not recorded','National ID','Passport','Other']),
  field('documentNumber','ID or passport number (optional)','text',{optional:true}),
  choices('verification','ID verification status',['Not verified','Pending','Verified']),
  field('emergencyName','Emergency contact name','text',{optional:true,requiredNew:true}),
  field('emergencyPhone','Emergency contact phone','tel',{optional:true,requiredNew:true}),
  field('emergencyRelationship','Emergency contact relationship','text',{optional:true}),
  field('occupation','Occupation','text',{optional:true}),
  field('employer','Employer or business','text',{optional:true}),
  field('notes','Additional notes','textarea',{optional:true})
 ],
 leases:[ref('unitId','Unit','units',x=>x.name),ref('tenantId','Tenant','tenants',x=>x.name),field('start','Start date','date'),field('end','End date','date'),field('rent','Monthly rent','number'),field('deposit','Deposit','number'),choices('status','Status',['Active','Pending','Ended'])],
 payments:[ref('leaseId','Lease','leases',x=>unit(x.unitId)+' · '+tenant(x.tenantId)),choices('kind','Payment type',['Rent','Deposit','Deposit refund']),field('period','Billing month for rent','month',{optional:true}),field('amount','Amount','number'),field('date','Payment date','date'),choices('method','Payment method',['M-Pesa','Bank transfer','Cash','Card','Other']),field('reference','Reference','text',{optional:true})],
 expenses:[field('description','Description'),choices('category','Category',['Cleaning','Utilities','Repairs','Security','Insurance','Taxes','Other']),field('amount','Amount','number'),field('date','Date','date')],
maintenance:[ref('unitId','Unit','units',x=>x.name),field('description','Issue description'),
 field('serviceType','Service type (e.g. plumbing or electrical)','text',{optional:true,maxLength:120}),
 field('technicianName','Repairer name','text',{optional:true,maxLength:120}),field('technicianPhone','Repairer phone','tel',{optional:true,maxLength:40}),
 field('technicianCompany','Repair company','text',{optional:true,maxLength:120}),field('repairCost','Amount charged','number',{optional:true}),
 choices('priority','Priority',['Low','Medium','High']),field('date','Reported date','date'),choices('status','Status',['Open','In progress','Resolved'])]
};
function defaults(k){
 const d=new Date(),end=new Date(d.getFullYear()+1,d.getMonth(),d.getDate());
 return {date:today(),period:today().slice(0,7),kind:'Rent',start:today(),end:localDate(end),rent:0,deposit:0,amount:0,occupantCount:1,vehicleCount:0,status:({units:'Vacant',leases:'Active',maintenance:'Open'})[k],priority:'Medium',method:'M-Pesa',category:'Other',contactPreference:'Phone',documentType:'Not recorded',verification:'Not verified'};
}
function vehicleRow(v={}){
 return '<fieldset class="vehicle-row"><legend>Vehicle</legend>'+
  [['registration','Registration number',32],['make','Make',80],['model','Model',80],['color','Colour',80],['parkingBay','Parking bay',80]].map(([key,label,max])=>
   '<label class="field">'+label+'<input data-vehicle-field="'+key+'" maxlength="'+max+'" value="'+esc(v[key]||'')+'" '+(key==='registration'?'required':'')+'></label>').join('')+
  '<button type="button" class="secondary" data-remove-vehicle>Remove vehicle</button></fieldset>';
}
function openEditor(k,id=null,preset={}){
 if(!schemas[k])return;
 if(!canEdit(k)){toast('Your role cannot edit these records');return}
 const record=id?find(k,id):null;
 if(id&&!record)return;
 const val={...defaults(k),...record,...preset};if(k==='units'&&val.status==='Occupied')val.status='Vacant';
 if(k==='tenants'&&record)for(const key of ['occupantCount','vehicleCount'])if(record[key]===undefined)val[key]='';
 if(k==='payments'&&record&&!record.kind){val.kind='Rent';val.period=record.period||record.date.slice(0,7)}
 editing={k,id};
 const label={units:'unit',tenants:'tenant',leases:'lease',payments:'payment',expenses:'expense',maintenance:'maintenance request'}[k];
 $('#dialogTitle').textContent=(id?'Edit ':'Add ')+label;
 $('#fields').innerHTML=schemas[k].map(f=>{
  let options=f.ref?data[f.ref].map(x=>[x.id,f.format(x)]):(f.options||[]).map(x=>[x,x]);
  let value=val[f.key]??'';
  const required=(!f.optional||(f.requiredNew&&!id))?'required':'';
  let control=f.type==='select'?'<select name="'+f.key+'" '+required+'><option value="">Select…</option>'+options.map(([v,t])=>'<option value="'+esc(v)+'" '+(v===value?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select>':
   f.type==='textarea'?'<textarea name="'+f.key+'" rows="3">'+esc(value)+'</textarea>':
   '<input name="'+f.key+'" type="'+f.type+'" value="'+esc(value)+'" '+required+(f.maxLength?' maxlength="'+f.maxLength+'"':'')+(f.type==='number'?' min="'+(f.min??0)+'" step="'+(f.step??0.01)+'" '+(f.max!==undefined?'max="'+f.max+'"':''):'')+'>';
  return '<label class="field">'+esc(f.label)+control+'</label>';
 }).join('')+(k==='tenants'?'<section class="vehicle-section"><h3>Vehicle details</h3><p class="sub">Add details for each known vehicle. The total count can include vehicles whose details are not yet recorded.</p><div id="vehicleRows">'+(record?.vehicles||[]).map(vehicleRow).join('')+'</div><button type="button" class="secondary" data-add-vehicle>Add vehicle</button></section>':'')+
 (k==='maintenance'?'<p class="sub">Record a paid repair separately in Expenses when appropriate. The amount here does not automatically create an expense.</p>':'');
 $('#formError').textContent='';$('#editor').showModal();
 if(k==='leases'){
  const unitSelect=$('[name="unitId"]');
  unitSelect.addEventListener('change',()=>{const u=find('units',unitSelect.value);if(u&&!id){$('[name="rent"]').value=u.rent;$('[name="deposit"]').value=u.rent}});
 }
}
$('#fields').addEventListener('click',e=>{
 const add=e.target.closest('[data-add-vehicle]'),remove=e.target.closest('[data-remove-vehicle]');
 if(add){
  const rows=$('#vehicleRows'),count=rows.querySelectorAll('.vehicle-row').length;
  if(count>=20){toast('A household can record up to 20 vehicles.');return}
  rows.insertAdjacentHTML('beforeend',vehicleRow());
  const total=$('[name="vehicleCount"]');if(Number(total.value)<count+1)total.value=String(count+1);
 }
 if(remove)remove.closest('.vehicle-row').remove();
});
$('#editForm').addEventListener('submit',async e=>{
 e.preventDefault();if(!editing)return;
 const {k,id}=editing, form=new FormData(e.target), item={...(id?find(k,id):{}),id:id||crypto.randomUUID()};
 for(const f of schemas[k]){
  const raw=form.get(f.key);
  if(f.optional&&f.type==='number'&&(raw===null||raw==='')){delete item[f.key];continue}
  item[f.key]=f.type==='number'?Number(raw):String(raw||'').trim();
 }
 if(k==='tenants'){
  const rows=[...document.querySelectorAll('#vehicleRows .vehicle-row')];
  item.vehicles=rows.map(row=>Object.fromEntries([...row.querySelectorAll('[data-vehicle-field]')].map(input=>[input.dataset.vehicleField,input.value.trim()])));
  if(item.vehicleCount===undefined&&!rows.length)delete item.vehicles;
  if((item.vehicles?.length||0)>(item.vehicleCount??0)){$('#formError').textContent='Vehicle count must cover all recorded vehicle details.';return}
 }
 if(k==='leases'&&item.end<item.start){$('#formError').textContent='End date must follow the start date.';return}
 if(k==='payments'&&item.kind==='Rent'&&!item.period){$('#formError').textContent='Select a billing month for rent.';return}
 if((k==='payments'||k==='expenses')&&item.amount<=0){$('#formError').textContent='Amount must be greater than zero.';return}
 const next=structuredClone(data);
 if(id)next[k]=next[k].map(x=>x.id===id?item:x);else next[k].push(item);
 const submit=$('#editForm [type="submit"]');submit.disabled=true;
 try{await save(next);$('#editor').close();toast('Record saved')}catch(err){$('#formError').textContent=err.message}finally{submit.disabled=false}
});
async function removeRecord(id){
 if(!canEdit(page))return toast('Your role cannot edit these records');
 if(!confirm('Delete this record? This cannot be undone.'))return;
 const next=structuredClone(data);next[page]=next[page].filter(x=>x.id!==id);
 try{await save(next);toast('Record deleted')}catch(err){toast(err.message+' · Check linked records.')}
}
function settings(){
 $('#content').innerHTML=head('Workspace','Settings','Configure your property and manage your data.')+
 '<section class="card settings-card"><h2>Property details</h2><form id="settingsForm"><label class="field">Property name<input name="name" required value="'+esc(data.settings.name)+'"></label><label class="field">Currency<select name="currency">'+['KES','USD','GBP','EUR','UGX','TZS','ZAR','NGN','GHS'].map(c=>'<option '+(c===data.settings.currency?'selected':'')+'>'+c+'</option>').join('')+'</select></label><p class="muted">Changing currency changes the display label. Existing amounts stay the same.</p><button class="primary">Save settings</button></form></section>'+
 '<section class="card settings-card"><h2>Property photograph</h2><p class="muted">Choose a photo of your building for the overview backdrop.</p><div class="actions"><button class="secondary" data-action="photo">Choose photo</button><button class="secondary" data-action="reset-photo">Reset background</button></div></section>'+
 '<section class="card settings-card"><h2>Data and backups</h2><p class="muted">Download a copy of your records or restore a previously exported backup. Restoring replaces the current workspace. Audit history is retained.</p><div class="actions"><button class="secondary" data-action="export">Export workspace</button><button class="secondary" data-action="import">Restore workspace</button></div></section>';
 $('#settingsForm').addEventListener('submit',async e=>{
  e.preventDefault();const f=new FormData(e.target),next=structuredClone(data);next.settings={...next.settings,name:String(f.get('name')).trim(),currency:f.get('currency')};
  try{await save(next);toast('Settings saved')}catch(err){toast(err.message)}
 });
}
$('#photoFile').addEventListener('change',async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)){toast('Choose a JPEG, PNG or WebP image');return}
 try{
  const bitmap=await createImageBitmap(file),scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
  const next=structuredClone(data);next.settings.heroImage=canvas.toDataURL('image/jpeg',0.78);
  await save(next);toast('Property photo saved');
 }catch(err){toast('Photo could not be saved: '+err.message)}
});
function exportBackup(){
 const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='rentledger-backup-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('#importFile').addEventListener('change',async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 try{const next=JSON.parse(await file.text());next.revision=data.revision;
  if(!confirm('Replace all current records with this backup?'))return;
  next.restoreHistory=true;
  await save(next);toast('Backup restored');
 }catch(err){toast('Restore failed: '+err.message)}
});
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.slide){featuredIndex=(featuredIndex+Number(b.dataset.slide)+6)%6;dashboard();return}
 if(b.dataset.result){const [k,id]=b.dataset.result.split(':');$('#searchDialog').close();navigate(k);return openEditor(k,id)}
 if(b.dataset.page){if($('#searchDialog').open)$('#searchDialog').close();return navigate(b.dataset.page)}
 if(b.dataset.add)return openEditor(b.dataset.add);
 if(b.dataset.statement)return statement(b.dataset.statement);
 if(b.id==='closeStatement')return $('#statement').close();
 if(b.id==='printStatement')return window.print();
 if(b.dataset.pay)return openEditor('payments',null,{leaseId:b.dataset.pay,period:ledgerMonth||today().slice(0,7)});
 if(b.dataset.edit)return openEditor(page,b.dataset.edit);
 if(b.dataset.delete)return removeRecord(b.dataset.delete);
 if(b.id==='settingsBtn')return navigate('settings');
 if(['closeDialog','cancelDialog'].includes(b.id))return $('#editor').close();
 if(b.dataset.action==='export')return exportBackup();
 if(b.dataset.action==='import')return $('#importFile').click();
 if(b.dataset.action==='photo')return $('#photoFile').click();
 if(b.dataset.action==='reset-photo'){
  const next=structuredClone(data);delete next.settings.heroImage;
  try{await save(next);toast('Default background restored')}catch(err){toast(err.message)}return;
 }
});
function searchWorkspace(){
 const q=$('#globalSearch').value.trim().toLowerCase();
 let results=Object.entries(pages).filter(([k,v])=>v.toLowerCase().includes(q)).map(([k,v])=>'<button data-page="'+k+'">'+icon(k)+'<span>'+esc(v)+'</span><small>Page</small></button>');
 if(q)for(const k of ['units','tenants','leases','payments','expenses','maintenance']){
  for(const x of data[k]){
   const label=k==='units'?x.name:k==='tenants'?x.name:k==='leases'?unit(x.unitId)+' · '+tenant(x.tenantId):k==='payments'?unit(lease(x.leaseId)?.unitId)+' · '+(x.reference||'Payment'):x.description;
   if(String(label||'').toLowerCase().includes(q))results.push('<button data-result="'+k+':'+esc(x.id)+'">'+icon(k)+'<span>'+esc(label)+'</span><small>'+pages[k]+'</small></button>');
  }
 }
 $('#searchResults').innerHTML=results.slice(0,14).join('')||'<p class="empty">No matching records.</p>';
}
$('#searchBtn').addEventListener('click',()=>{$('#globalSearch').value='';searchWorkspace();$('#searchDialog').showModal();$('#globalSearch').focus()});
$('#globalSearch').addEventListener('input',searchWorkspace);
$('#closeSearch').addEventListener('click',()=>$('#searchDialog').close());
startPlatform();
