// Local demonstration only. The database is in memory and resets on exit.
const {openStore}=require('./store');
const {createServer}=require('./server');
const store=openStore(':memory:');
store.bootstrap('owner@rentledger.test','LocalPreviewOwner2026!');
store.createUser({name:'Preview Manager',email:'manager@rentledger.test',role:'manager',password:'LocalPreviewManager2026!'});
const app=createServer({store,env:{PORT:'3217',HOST:'127.0.0.1'}});
app.server.on('error',err=>{console.error('Could not start preview:',err.message);store.close();process.exitCode=1});
app.server.listen(app.port,app.host,()=>{
 console.log('RentLedger preview: http://127.0.0.1:3217/login');
 console.log('Owner: owner@rentledger.test / LocalPreviewOwner2026!');
 console.log('Manager: manager@rentledger.test / LocalPreviewManager2026!');
 console.log('Keep this window open while using the preview. Press Ctrl+C to stop.');
});
app.server.on('close',()=>store.close());
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>app.server.close(()=>process.exit()));
