const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
test('browser startup, navigation and role-aware tenant form',async()=>{
 const elements=new Map();
 function element(s){
  if(!elements.has(s))elements.set(s,{innerHTML:'',textContent:'',value:'',hidden:false,dataset:{},style:{setProperty(){},removeProperty(){}},events:{},
   addEventListener(k,f){this.events[k]=f},showModal(){this.open=true},close(){this.open=false},focus(){},insertAdjacentHTML(_,v){this.innerHTML=v+this.innerHTML}});
  return elements.get(s);
 }
 const data={revision:0,settings:{name:'Test Property',currency:'KES'},units:[],tenants:[],leases:[],payments:[],expenses:[],maintenance:[],audit:[]};
 const tones=[];
 class TestAudio {
  constructor(){this.state='running';this.currentTime=0;this.destination={}}
  createOscillator(){return {frequency:{set value(v){tones.push(v)}},connect(){},start(){},stop(){}}}
  createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}}}
 }
 const context=vm.createContext({
  document:{body:element('body'),documentElement:element('html'),querySelector:element,querySelectorAll(){return []},addEventListener(){}},
  window:{scrollTo(){},AudioContext:TestAudio},localStorage:{getItem(){return null},setItem(){},removeItem(){}},
  fetch:async url=>({ok:true,status:200,json:async()=>url==='/api/session'?{user:{id:'a',name:'Admin',role:'admin'},csrf:'test'}:url==='/api/notifications'?[]:data}),
  setTimeout,clearTimeout,setInterval:()=>0,clearInterval,structuredClone,Intl,Date,Map,Set,Number,Math,JSON,String,Error,RegExp,Array,Object,console,crypto:require('node:crypto')
 });
 const root=path.join(__dirname,'..','public');
 for(const f of ['platform.js','billing.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),context);
 await new Promise(resolve=>setImmediate(resolve));
 assert(element('#content').innerHTML.includes('Property<br>at a'));
 assert(element('#content').innerHTML.includes('Contracts &amp; agreements'));
 vm.runInContext("navigate('leases')",context);
 assert(element('#content').innerHTML.includes('Contracts &amp; agreements'));
 assert(element('#content').innerHTML.includes('data-agreements'));
 vm.runInContext("navigate('tenants');openEditor('tenants')",context);
 assert(element('#fields').innerHTML.includes('emergencyPhone'));
 vm.runInContext("platformUser.role='viewer';openEditor('tenants')",context);
 assert.equal(vm.runInContext("canEdit('tenants')",context),false);
 assert.equal(await vm.runInContext("playSound('overdue')",context),true);assert.equal(tones.length,3);
});
