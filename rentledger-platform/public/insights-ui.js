const insightWorkerUrl=new URL('insights-worker.js',document.currentScript.src);
let insightFilters=null,insightReport=null,insightWorker=null,insightRun=0;
function insightData(){
 return {units:data.units.map(({id,name,status})=>({id,name,status})),
  leases:data.leases.map(({id,unitId,start,end,rent,status,billingPolicy})=>({id,unitId,start,end,rent,status,billingPolicy})),
  payments:data.payments.map(({leaseId,amount,date,kind,period})=>({leaseId,amount,date,kind,period})),
  expenses:data.expenses.map(({amount,date})=>({amount,date}))};
}
function computeInsights(input,filters){
 return new Promise((resolve,reject)=>{
  let worker;
  const fallback=()=>{try{resolve(RentLedgerInsights.analyze(input,filters))}catch(e){reject(e)}};
  try{
   worker=new Worker(insightWorkerUrl);insightWorker=worker;
   worker.onmessage=e=>{worker.terminate();if(insightWorker===worker)insightWorker=null;
    if(e.data.error)reject(Error(e.data.error));else resolve(e.data.result)};
   worker.onerror=()=>{worker.terminate();if(insightWorker===worker)insightWorker=null;fallback()};
   worker.postMessage({data:input,filters});
  }catch{if(worker)worker.terminate();fallback()}
 });
}
function insightDelta(value,previous,percentage=false){
 if(value==null||previous==null||(!percentage&&previous===0))return 'No prior baseline';
 const delta=percentage?value-previous:(value-previous)/Math.abs(previous)*100;
 const rounded=Math.round(delta*10)/10;
 return (rounded>0?'+':'')+rounded+(percentage?' pp':'%')+' vs prior month';
}
function insightCard(label,value,comparison){
 return '<article class="insight-kpi"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(comparison)+'</small></article>';
}
function insightMonthLabel(m){
 return new Date(m+'-01T12:00:00Z').toLocaleDateString('en',{month:'short',year:'2-digit',timeZone:'UTC'});
}
function renderInsights(){
 if(!insightFilters)insightFilters={month:today().slice(0,7),unitId:'',months:6};
 if(insightFilters.unitId&&!data.units.some(u=>u.id===insightFilters.unitId))insightFilters.unitId='';
 if(insightWorker){insightWorker.terminate();insightWorker=null}
 const run=++insightRun,filters={...insightFilters,today:today()};
 $('#content').innerHTML=head('Portfolio intelligence','Business intelligence','Explore rental performance using recorded charges, receipts and expenses.')+
  '<section class="card insight-filters" aria-label="Analytics filters">'+
  '<label class="field">Reporting month<input id="insightMonth" type="month" min="1900-01" max="'+today().slice(0,7)+'" value="'+esc(filters.month)+'"></label>'+
  '<label class="field">Portfolio scope<select id="insightUnit"><option value="">All units</option>'+data.units.map(u=>'<option value="'+esc(u.id)+'" '+(u.id===filters.unitId?'selected':'')+'>'+esc(u.name)+'</option>').join('')+'</select></label>'+
  '<label class="field">Trend range<select id="insightRange"><option value="6" '+(filters.months===6?'selected':'')+'>6 months</option><option value="12" '+(filters.months===12?'selected':'')+'>12 months</option></select></label>'+
  '<button class="secondary" id="exportInsights" disabled>Export report CSV</button></section>'+
  '<div id="insightResults" aria-live="polite"><p class="sub">Calculating report…</p></div>';
 $('#insightMonth').addEventListener('change',e=>{if(e.target.value&&e.target.value<=today().slice(0,7)){insightFilters.month=e.target.value;renderInsights()}});
 $('#insightUnit').addEventListener('change',e=>{insightFilters.unitId=e.target.value;renderInsights()});
 $('#insightRange').addEventListener('change',e=>{insightFilters.months=Number(e.target.value);renderInsights()});
 computeInsights(insightData(),filters).then(report=>{
  if(run!==insightRun||page!=='analytics')return;
  insightReport=report;drawInsights(report,filters);
  $('#exportInsights').disabled=false;$('#exportInsights').addEventListener('click',()=>exportInsights(report,filters));
 }).catch(err=>{if(run===insightRun&&page==='analytics')$('#insightResults').textContent='Unable to calculate report: '+err.message});
}
function drawInsights(report,filters){
 const c=report.current,p=report.previous,rate=n=>n==null?'—':n+'%',cash=n=>n==null?'—':money(n);
 const cards=[
  insightCard('Rent received',cash(c.cash),insightDelta(c.cash,p.cash)),
  insightCard('Scheduled rent',cash(c.billed),insightDelta(c.billed,p.billed)),
  insightCard('Collection rate',rate(c.collectionRate),insightDelta(c.collectionRate,p.collectionRate,true)),
  insightCard('Outstanding rent',cash(c.outstanding),insightDelta(c.outstanding,p.outstanding)),
  insightCard('Occupancy',rate(c.occupancy),insightDelta(c.occupancy,p.occupancy,true)),
  insightCard('Net operating cash',cash(c.net),filters.unitId?'Expenses are not allocated by unit':insightDelta(c.net,p.net))
 ].join('');
 const max=Math.max(1,...report.trend.flatMap(m=>[m.cash,m.expenses||0]));
 const bars=report.trend.map(m=>'<button type="button" class="insight-bar" data-insight-month="'+m.month+'" aria-label="'+esc(insightMonthLabel(m.month)+', rent '+cash(m.cash)+(filters.unitId?'':', expenses '+cash(m.expenses)))+'">'+
  '<span class="insight-bar-pair"><i style="height:'+m.cash/max*100+'%"></i>'+(filters.unitId?'':'<i class="expense" style="height:'+m.expenses/max*100+'%"></i>')+'</span><small>'+esc(insightMonthLabel(m.month))+'</small></button>').join('');
 const trends=report.trend.map(m=>[esc(m.month),esc(cash(m.cash)),esc(cash(m.expenses)),esc(cash(m.net)),esc(rate(m.occupancy))]);
 const rows=c.rows.map(r=>['<button class="link-button" data-insight-unit="'+esc(r.unitId)+'">'+esc(unit(r.unitId))+'</button>',r.occupied?'Occupied':'Vacant',esc(cash(r.charge)),esc(cash(r.paid)),esc(cash(r.outstanding))]);
 $('#insightResults').innerHTML='<section class="insight-kpis" aria-label="Key performance indicators">'+cards+'</section>'+
  '<section class="card insight-chart"><div class="card-head"><div><h2>Cash trend</h2><p>Select a month to inspect its report.</p></div></div>'+
  '<div class="insight-bars">'+bars+'</div><div class="legend"><span><i class="dot"></i>Rent received</span>'+(filters.unitId?'':'<span><i class="dot exp"></i>Expenses</span>')+'</div>'+
  '<details><summary>View trend data</summary>'+table(['Month','Rent received','Expenses','Net cash','Occupancy'],trends)+'</details></section>'+
  '<section class="card table-card insight-units"><div class="card-head"><div><h2>Unit breakdown</h2><p>Select a unit to filter the report.</p></div></div>'+table(['Unit','Occupancy','Scheduled rent','Allocated rent','Outstanding'],rows)+'</section>'+
  '<p class="sub insight-note">Rent received uses payment dates. Collection rate uses rent allocated to the selected month, capped at scheduled charges. Outstanding includes unpaid scheduled rent through the selected month. Occupancy is measured at month end or today for the current month. Net cash excludes deposits and uses recorded expenses.</p>';
 $('#insightResults').querySelectorAll('[data-insight-month]').forEach(b=>b.addEventListener('click',()=>{insightFilters.month=b.dataset.insightMonth;renderInsights()}));
 $('#insightResults').querySelectorAll('[data-insight-unit]').forEach(b=>b.addEventListener('click',()=>{insightFilters.unitId=b.dataset.insightUnit;renderInsights()}));
}
function exportInsights(report,filters){
 const safe=v=>{if(typeof v==='number')return String(v);let s=String(v??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
 const rows=[['Month','Scheduled rent','Rent received','Expenses','Net operating cash','Collection rate (%)','Outstanding','Occupied units','Total units','Occupancy (%)'],
  ...report.trend.map(m=>[m.month,m.billed,m.cash,m.expenses,m.net,m.collectionRate,m.outstanding,m.occupied,m.units,m.occupancy])];
 const blob=new Blob([rows.map(r=>r.map(safe).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='rentledger-insights-'+filters.month+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
