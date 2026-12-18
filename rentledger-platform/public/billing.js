// Shared billing calculations. Existing leases retain their original full-month policy.
(function(root){
 const PRORATED='daily-prorated-v1';
 const monthIndex=m=>Number(m.slice(0,4))*12+Number(m.slice(5,7))-1;
 const round=n=>Math.round((n+Number.EPSILON)*100)/100;
 function monthlyCharge(lease,month){
  const first=lease.start.slice(0,7),last=lease.end.slice(0,7);
  if(month<first||month>last)return 0;
  if(lease.billingPolicy!==PRORATED)return lease.rent;
  const year=Number(month.slice(0,4)),m=Number(month.slice(5,7));
  const days=new Date(Date.UTC(year,m,0)).getUTCDate();
  const from=month===first?Number(lease.start.slice(8,10)):1;
  const to=month===last?Number(lease.end.slice(8,10)):days;
  return round(lease.rent*(to-from+1)/days);
 }
 function chargeThrough(lease,month){
  const first=lease.start.slice(0,7),end=lease.end.slice(0,7),last=month<end?month:end;
  const count=Math.max(0,monthIndex(last)-monthIndex(first)+1);
  if(!count)return 0;
  if(lease.billingPolicy!==PRORATED)return round(count*lease.rent);
  if(first===last)return monthlyCharge(lease,first);
  return round(monthlyCharge(lease,first)+monthlyCharge(lease,last)+Math.max(0,count-2)*lease.rent);
 }
 const api={PRORATED,monthlyCharge,chargeThrough,round};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else root.RentLedgerBilling=api;
})(globalThis);
