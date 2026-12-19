importScripts('billing.js','insights.js');
self.onmessage=e=>{
 try{self.postMessage({result:RentLedgerInsights.analyze(e.data.data,e.data.filters)})}
 catch(err){self.postMessage({error:err.message})}
};
