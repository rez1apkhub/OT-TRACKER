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
 eq('!!pendingPrevious',true);run('acceptPrevious()');
 eq("S.rec['2026-01-01'][2]",.5);eq('S.mon["2026-01"].r',32900);eq('ready()',false);eq('S.cfg.name','Existing user');
 run("YR=2026;M=1;chooseDesignation({value:'Operator'});openPasswordSettings()");
 el('authNew').value='TestPassword1';el('authConfirm').value='different';await run('submitAuth()');
 eq('authRecord',null);eq("$('authError').textContent",'Passwords do not match.');
 el('authConfirm').value='TestPassword1';await run('submitAuth()');
 eq('validVerifier(authRecord)',true);assert(!store.get('ot_tracker_v2_password_v1').includes('TestPassword1'));assert(!store.get('ot_tracker_v2').includes('TestPassword1'));
 eq('authMode','');
 const authorize=async(password='TestPassword1')=>{el('authCurrent').value=password;await run('submitAuth()')};
 run("saveSalary('r',34000)");eq('S.mon["2026-01"].r',32900);
 await authorize('wrong');eq('S.mon["2026-01"].r',32900);eq("$('authError').textContent",'Incorrect password.');
 run('closeAuth()');eq('S.mon["2026-01"].r',32900);
 run("saveSalary('r',34000)");await authorize();eq('S.mon["2026-01"].r',34000);
 // First note is a new entry; subsequent edits must authenticate.
 run("saveBonusNote('Eid bonus <example>')");eq('S.mon["2026-01"].note','Eid bonus <example>');
 eq("all().includes('Eid bonus &lt;example&gt;')",true);
 run("saveBonusNote('Revised note')");eq('S.mon["2026-01"].note','Eid bonus <example>');
 await authorize();eq('S.mon["2026-01"].note','Revised note');
 eq("all().includes('Revised note')",true);
 eq("home().includes('barvalue')",true);eq("rec().includes('record-hours')",true);
 // New OT entry can be added without auth, edit/overwrite/delete cannot.
 run("ed=null;MODE='regular';DT='g';$('fd').value='2026-01-03';$('fsh').value='16';$('fsm').value='00';$('feh').value='20';$('fem').value='00';$('fi').value='.5';sd()");
 eq("S.rec['2026-01-03'][2]",.5);eq('authMode','');
 run("ed=null;$('fd').value='2026-01-03';$('fi').value='1';sd()");
 eq("S.rec['2026-01-03'][2]",.5);await authorize();eq("S.rec['2026-01-03'][2]",1);
 run("ed='2026-01-03';dl()");eq("!!S.rec['2026-01-03']",true);await authorize();eq("!!S.rec['2026-01-03']",false);
 run("saveParam('bp',{value:'40'},0,100)");eq('S.cfg.bp',45);run('closeAuth()');eq('S.cfg.bp',45);
 run("saveParam('bp',{value:'40'},0,100)");await authorize();eq('S.cfg.bp',40);
 // Backup copy protected; password verifier deliberately absent.
 el('bk').value='';run('bk()');eq("$('bk').value",'');await authorize();
 assert(JSON.parse(el('bk').value).mon['2026-01'].note==='Revised note');assert(!el('bk').value.includes('TestPassword1'));assert(!el('bk').value.includes('iterations'));
 // Reload automatically uses exact old localStorage keys, including verifier.
 const restarted=boot(store);assert.equal(restarted.run("S.mon['2026-01'].note"),'Revised note');assert.equal(restarted.run('validVerifier(authRecord)'),true);
 // Legacy restore requires password, preserves verifier and preserves a safety copy.
 const verifier=store.get('ot_tracker_v2_password_v1');
 el('bk').value=JSON.stringify(legacy);run('rs()');eq('pendingRestore',null);
 await authorize();eq('pendingRestore.cfg.name','Existing user');run('applyRestore()');eq('S.mon["2026-01"].r',32900);assert.equal(store.get('ot_tracker_v2_password_v1'),verifier);
 run('restoreSafety()');eq('pendingRestore',null);await authorize();run('applyRestore()');eq('S.mon["2026-01"].note','Revised note');
 assert.equal(store.get('ot_tracker_v2_password_v1'),verifier);
 // Change password requires current password, validates new confirmation and persists.
 run('openPasswordSettings()');el('authNew').value='AnotherPass2';el('authConfirm').value='AnotherPass2';await authorize('wrong');assert.equal(store.get('ot_tracker_v2_password_v1'),verifier);await authorize();
 assert.notEqual(store.get('ot_tracker_v2_password_v1'),verifier);
 assert.equal(await run("matchesPassword('AnotherPass2')"),true);assert.equal(await run("matchesPassword('TestPassword1')"),false);
 run('eraseAll()');eq('S.mon["2026-01"].note','Revised note');await authorize('AnotherPass2');eq('Object.keys(S.rec).length',0);eq('validVerifier(authRecord)',true);
 run('restoreSafety()');await authorize('AnotherPass2');run('applyRestore()');eq('S.mon["2026-01"].note','Revised note');
 console.log('PASS: real PBKDF2 password set/change, wrong-password and cancel protection, new OT entry, edit/replace/delete guards, note edit and report, legacy restore, safety restore, erase guard, reload and verifier preservation.');
})().catch(e=>{console.error(e);process.exitCode=1});
