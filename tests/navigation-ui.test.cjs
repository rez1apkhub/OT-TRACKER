'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),{webcrypto,pbkdf2Sync}=require('node:crypto');
const src=fs.readFileSync('www/app.js','utf8'),K='ot_tracker_v2',P=K+'_pin_v2',SEEN=K+'_accepted_release';
const salt='a9'.repeat(16),pin='01234567',verifier={v:2,iterations:600000,salt,hash:pbkdf2Sync(pin,Buffer.from(salt,'hex'),600000,32,'sha256').toString('hex'),hint:'Example clue'};
const fixture={schema:3,cfg:{name:'Sample Employee',designation:'Operator',gross:32000,bp:45,dv:104},rec:{'2026-01-01':['16:00','20:00',.5,'g']},mon:{'2026-01':{b:33997,r:1079201,note:'Eid bonus <check>'}},gy:{'2026':32000}};
function boot(store=new Map([[K,JSON.stringify(fixture)],[P,JSON.stringify(verifier)],[SEEN,'2.4.1.dev']])){
 const elems=new Map(),native={},events={};let exits=0;
 function el(id){if(!elems.has(id)){const c=new Set();elems.set(id,{value:'',innerHTML:'',textContent:'',style:{},classList:{contains:k=>c.has(k),add:k=>c.add(k),remove:k=>c.delete(k),toggle:(k,v)=>v?c.add(k):c.delete(k)},focus(){},select(){}})}return elems.get(id)}
 const doc={visibilityState:'visible',getElementById:el,body:el('body'),querySelectorAll:()=>[],addEventListener:(k,f)=>events[k]=f,execCommand:()=>true};
 const app={addListener:(k,f)=>{native[k]=f;return Promise.resolve({remove(){}})},exitApp:async()=>{exits++}};
 const ctx=vm.createContext({console,Date,JSON,Math,Number,Set,Object,Array,TextEncoder,Uint8Array,crypto:webcrypto,document:doc,window:{scrollTo(){},addEventListener(){},Capacitor:{isNativePlatform:()=>true,getPlatform:()=> 'android',Plugins:{App:app}}},navigator:{},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},setTimeout:()=>0,clearTimeout(){},confirm:()=>true});
 vm.runInContext(src,ctx);return {run:s=>vm.runInContext(s,ctx),el,native,events,store,exits:()=>exits};
}
const equal=(a,s,v)=>assert.equal(a.run(s),v,s);
(async()=>{
 const a=boot(),r=a.run,back=a.native.backButton;
 assert.equal(typeof back,'function');equal(a,'appLocked',true);
 const lock=a.el('v').innerHTML;
 assert(lock.includes('readonly inputmode="none"'));
 assert.equal((lock.match(/class="pin-key(?: pin-key-action)?"/g)||[]).length,12);
 assert(lock.includes('Unlock OT Tracker')&&lock.includes('Show Hint')&&lock.includes('Forgot PIN'));
 assert(!lock.includes('Sample Employee'));
 await r('submitUnlock()');equal(a,'lockTries',0);assert(a.el('unlockError').textContent.includes('6–8'));
 // Exact keypad digits (including leading zero), length cap, deletion and clearing.
 r("pinKey('0');pinKey('1');pinKey('2');pinKey('3');pinKey('4');pinKey('5');pinKey('6');pinKey('7');pinKey('8')");
 assert.equal(a.el('unlockPassword').value,pin);
 r("pinKey('back')");assert.equal(a.el('unlockPassword').value,'0123456');
 r("pinKey('clear')");assert.equal(a.el('unlockPassword').value,'');
 const key=k=>a.events.keydown({key:k,target:{tagName:'BODY'},preventDefault(){}});
 for(const digit of pin)key(digit);
 assert.equal(a.el('unlockPassword').value,pin);
 await r('submitUnlock()');equal(a,'appLocked',false);
 // Every primary tab returns to Home rather than exiting.
 for(const tab of ['rec','sal','all','set']){
  r("go('"+tab+"')");await back();equal(a,'tab','home');assert.equal(a.exits(),0);
 }
 // Restore preview is dismissed, never applied.
 const original=a.store.get(K);
 r("go('set');previewRestore(migrate({cfg:{},rec:{}}))");assert(a.el('mod').classList.contains('show'));
 await back();assert(!a.el('mod').classList.contains('show'));equal(a,'pendingRestore',null);equal(a,'tab','set');assert.equal(a.store.get(K),original);
 // Editing sheet back closes only; existing data remains intact.
 r("go('rec');openE('2026-01-01')");assert(a.el('mod').classList.contains('show'));
 await back();assert(!a.el('mod').classList.contains('show'));equal(a,'ed',null);equal(a,'tab','rec');
 await back();equal(a,'tab','home');
 // Root back calls the actual App plugin exit method and locks the session.
 await back();assert.equal(a.exits(),1);equal(a,'appLocked',true);assert(!a.el('v').innerHTML.includes('Sample Employee'));assert.equal(a.store.get(K),original);
 r('toggleHint()');equal(a,'showHint',true);await back();equal(a,'showHint',false);assert.equal(a.exits(),1);
 await back();assert.equal(a.exits(),2);
 // Cancel PIN grant with Android back; cannot set a new PIN without verification.
 r("pinGrant={kind:'reset',until:Date.now()+10000};renderAppLock()");const prior=a.store.get(P);
 await back();equal(a,'pinGrant',null);equal(a,'appLocked',true);assert.equal(a.store.get(P),prior);assert.equal(a.exits(),2);
 // Pending previous-data consent may exit without any restore/erase decision.
 const restore=boot(new Map([[K,original],[P,JSON.stringify(verifier)],[SEEN,'old-release']]));
 restore.el('unlockPassword').value=pin;await restore.run('submitUnlock()');equal(restore,'!!pendingPrevious',true);
 await restore.native.backButton();equal(restore,'!!pendingPrevious',true);assert.equal(restore.exits(),1);assert.equal(restore.store.get(K),original);
 // All Data retains all seven quantities and puts bonus amount/note into a separate block.
 const html=r('all()');assert(html.includes('monthly-entry'));assert(html.includes('month-bonus-amount'));assert(html.includes('৳ 33,997.00'));assert(html.includes('৳ 10,79,201.00'));
 assert(html.includes('Eid bonus &lt;check&gt;'));assert(!html.includes('<check>'));assert(!html.includes('<table'));assert(html.includes('OT earnings')&&html.includes('Night bill')&&html.includes('Total earnings')&&html.includes('Salary received'));
 assert(html.includes('Days <b>1</b>')&&html.includes('ON <b>0</b>')&&html.includes('OT hrs <b>3.50</b>'));
 assert(html.includes("go('rec')"));
 console.log('PASS: Android back listener, modal close, tab return, native exit from home/lock/consent, cancellation, persistent data, built-in keypad, and responsive month/bonus report.');
})().catch(e=>{console.error(e);process.exitCode=1});
