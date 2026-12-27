'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{webcrypto}=require('node:crypto');
const source=fs.readFileSync('www/app.js','utf8');
function boot(store=new Map()){
 const els=new Map();
 function el(id){if(!els.has(id)){const cl=new Set();els.set(id,{value:'',textContent:'',innerHTML:'',style:{},classList:{add:x=>cl.add(x),remove:x=>cl.delete(x),contains:x=>cl.has(x),toggle:(x,b)=>b?cl.add(x):cl.delete(x)},focus(){},select(){}})}return els.get(id)}
 const ctx=vm.createContext({console,Date,JSON,Math,Number,Set,Object,Array,TextEncoder,Uint8Array,crypto:webcrypto,localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},document:{getElementById:el,body:el('body'),querySelectorAll:()=>[],execCommand:()=>true},window:{scrollTo:()=>{}},navigator:{},setTimeout:()=>0,clearTimeout:()=>{},confirm:()=>true});
 vm.runInContext(source,ctx);
 return {run:s=>vm.runInContext(s,ctx),el,store};
}
const legacy={cfg:{gross:30000,bp:40,dv:104,conv:20,pf:10,prev:100,name:'Existing user'},rec:{'2026-01-01':['16:00','20:00',.5,'g']},mon:{'2026-01':{b:2000,l:100,t:25,r:32900}},gy:{'2026':30000}};
(async()=>{
 const a=boot(new Map([['ot_tracker_v2',JSON.stringify(legacy)]])),{run,el,store}=a;
 const eq=(expr,value)=>assert.equal(run(expr),value,expr);
 // Simulate an already PIN-authenticated session. Real lock verification is covered separately.
 run('appLocked=false;render();acceptPrevious()');
 eq("S.rec['2026-01-01'][2]",.5);eq('S.mon["2026-01"].r',32900);
 run("YR=2026;M=1;chooseDesignation({value:'Operator'});saveSalary('r',34000)");eq('S.mon["2026-01"].r',34000);
 run("saveBonusNote('Eid bonus <example>')");eq("all().includes('Eid bonus &lt;example&gt;')",true);
 run("saveBonusNote('Revised note')");eq('S.mon["2026-01"].note','Revised note');
 eq("all().includes('Revised note')",true);eq("home().includes('barvalue')",true);eq("rec().includes('record-hours')",true);
 run("ed=null;MODE='regular';DT='g';$('fd').value='2026-01-03';$('fsh').value='16';$('fsm').value='00';$('feh').value='20';$('fem').value='00';$('fi').value='.5';sd()");
 eq("S.rec['2026-01-03'][2]",.5);
 run("ed=null;$('fd').value='2026-01-03';$('fi').value='1';sd()");eq("S.rec['2026-01-03'][2]",1);
 run("ed='2026-01-03';dl()");eq("!!S.rec['2026-01-03']",false);
 run("saveParam('bp',{value:'40'},0,100)");eq('S.cfg.bp',40);
 run('bk()');assert.equal(JSON.parse(el('bk').value).mon['2026-01'].note,'Revised note');
 el('bk').value=JSON.stringify(legacy);run('rs();applyRestore()');eq('S.mon["2026-01"].r',32900);
 run('restoreSafety();applyRestore()');eq('S.mon["2026-01"].note','Revised note');
 run('eraseAll()');eq('Object.keys(S.rec).length',0);
 run('restoreSafety();applyRestore()');eq('S.mon["2026-01"].note','Revised note');
 // Lock prevents ordinary mutation; no separate password modal remains.
 run("lockApp();saveSalary('r',999);eraseAll();bk()");eq('S.mon["2026-01"].r',34000);eq('backupText()','');
 assert(!fs.readFileSync('www/index.html','utf8').includes('authMod'));
 console.log('PASS: unlocked salary and bonus edits, OT add/replace/delete, settings, backup, restore, safety copy, erase, report note and lock guards without internal password prompts.');
})().catch(e=>{console.error(e);process.exitCode=1});
