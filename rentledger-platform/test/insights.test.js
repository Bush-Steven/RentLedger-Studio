const test=require('node:test'),assert=require('node:assert/strict');
const {analyze,shiftMonth,monthEnd}=require('../public/insights');
const fixture=()=>({
 units:[{id:'u1'},{id:'u2'}],
 leases:[
  {id:'l1',unitId:'u1',start:'2026-01-01',end:'2026-12-31',rent:10000,status:'Active'},
  {id:'l2',unitId:'u2',start:'2026-02-15',end:'2026-03-14',rent:2800,status:'Ended',billingPolicy:'daily-prorated-v1'},
  {id:'l3',unitId:'u2',start:'2026-03-01',end:'2026-12-31',rent:90000,status:'Pending'}],
 payments:[
  {leaseId:'l1',date:'2026-01-10',period:'2026-01',amount:6000,kind:'Rent'},
  {leaseId:'l1',date:'2026-02-10',period:'2026-02',amount:10000,kind:'Rent'},
  {leaseId:'l1',date:'2026-03-10',period:'2026-01',amount:3000,kind:'Rent'},
  {leaseId:'l1',date:'2026-03-11',amount:5000,kind:'Deposit'},
  {leaseId:'l1',date:'2026-03-28',amount:9000,kind:'Rent'},
  {leaseId:'l2',date:'2026-02-20',period:'2026-02',amount:1400,kind:'Rent'}],
 expenses:[{date:'2026-03-10',amount:500},{date:'2026-03-25',amount:1000}]
});
const filters={month:'2026-03',today:'2026-03-15',months:6};
test('cash, allocations, proration, arrears and historical occupancy use their proper dates',()=>{
 const {current:c,previous:p,trend}=analyze(fixture(),filters);
 assert.equal(c.billed,11264.52);assert.equal(c.cash,3000);assert.equal(c.expenses,500);assert.equal(c.net,2500);
 assert.equal(c.allocated,0);assert.equal(c.outstanding,12264.52);assert.equal(c.occupied,1);assert.equal(c.occupancy,50);
 assert.equal(p.billed,11400);assert.equal(p.cash,11400);assert.equal(p.outstanding,4000);assert.equal(p.occupancy,100);
 assert.equal(trend.length,6);assert.equal(trend[0].month,'2025-10');
});
test('unit reports do not attribute property expenses and empty portfolios have no rates',()=>{
 const c=analyze(fixture(),{...filters,unitId:'u2',months:12}).current;
 assert.equal(c.expenses,null);assert.equal(c.net,null);assert.equal(c.billed,1264.52);assert.equal(c.occupancy,0);
 const empty=analyze({units:[],leases:[],payments:[],expenses:[]},filters).current;
 assert.equal(empty.occupancy,null);assert.equal(empty.collectionRate,null);assert.equal(empty.outstanding,0);
});
test('overpayments are capped for collection rate and do not settle other months',()=>{
 const d=fixture();d.payments.push({leaseId:'l1',date:'2026-03-12',period:'2026-03',amount:15000,kind:'Rent'});
 const c=analyze(d,filters).current;assert.equal(c.allocated,10000);assert.equal(c.outstanding,2264.52);
});
test('calendar helpers handle year boundaries and leap years and reject invalid filters',()=>{
 assert.equal(shiftMonth('2026-01',-1),'2025-12');assert.equal(monthEnd('2028-02'),'2028-02-29');
 assert.throws(()=>analyze(fixture(),{...filters,month:'2026-13'}));
 assert.throws(()=>analyze(fixture(),{...filters,month:'2026-04'}));
});
