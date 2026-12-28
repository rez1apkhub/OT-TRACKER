'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),{webcrypto,pbkdf2Sync}=require('node:crypto');
const src=fs.readFileSync('www/app.js','utf8'),K='ot_tracker_v2',P=K+'_pin_v2',SEEN=K+'_accepted_release';
const salt='a9'.repeat(16),pin='01234567',verifier={v:2,iterations:600000,salt,hash:pbkdf2Sync(pin,Buffer.from(salt,'hex'),600000,32,'sha256').toString('hex'),hint:'Example clue'};
const currentYear=new Date().getFullYear();
const fixture={schema:3,cfg:{name:'Sample Employee',designation:'Operator',gross:32000,bp:45,dv:104},rec:{'2026-01-01':['16:00','20:00',.5,'g']},mon:{'2026-01':{b:33997,r:1079201,note:'Eid bonus <check>'}},gy:{'2026':32000,[currentYear]:32000}};
function boot(store=new Map([[K,JSON.stringify(fixture)],[P,JSON.stringify(verifier)],[SEEN,'2.4.2.dev']])){
 const elems=new Map(),native={},events={},timers=new Map();let exits=0,haptics=0,nextTimer=1;
 function el(id){if(!elems.has(id)){const c=new Set();elems.set(id,{value:'',innerHTML:'',textContent:'',style:{},classList:{contains:k=>c.has(k),add:k=>c.add(k),remove:k=>c.delete(k),toggle:(k,v)=>v?c.add(k):c.delete(k)},focus(){},select(){}})}return elems.get(id)}
 const doc={visibilityState:'visible',getElementById:el,body:el('body'),querySelectorAll:()=>[],addEventListener:(k,f)=>events[k]=f,execCommand:()=>true};
 const app={addListener:(k,f)=>{native[k]=f;return Promise.resolve({remove(){}})},exitApp:async()=>{exits++}};
 const ctx=vm.createContext({console,Date,JSON,Math,Number,Set,Object,Array,TextEncoder,Uint8Array,crypto:webcrypto,document:doc,window:{scrollTo(){},addEventListener(){},Capacitor:{isNativePlatform:()=>true,getPlatform:()=> 'android',registerPlugin:n=>{assert.equal(n,'DeviceSecurity');return {tapFeedback:async()=>{haptics++}}},Plugins:{App:app}}},navigator:{},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},setTimeout:(f,ms)=>{const n=nextTimer++;timers.set(n,{f,ms});return n},clearTimeout:n=>timers.delete(n),confirm:()=>true});
 vm.runInContext(src,ctx);const run=s=>vm.runInContext(s,ctx);return {run,el,native,events,store,exits:()=>exits,haptics:()=>haptics,flushAuto:async()=>{const n=run('autoPinTimer'),t=timers.get(n);if(t){timers.delete(n);await t.f()}},timerCount:()=>timers.size};
}
const equal=(a,s,v)=>assert.equal(a.run(s),v,s);
(async()=>{
 const a=boot(),r=a.run,back=a.native.backButton;
 assert.equal(typeof back,'function');equal(a,'appLocked',true);
 const lock=a.el('v').innerHTML;
 assert(lock.includes('readonly inputmode="none"'));
 assert.equal((lock.match(/class="pin-key(?: pin-key-action)?"/g)||[]).length,12);
 assert(!lock.includes('Unlock OT Tracker')&&lock.includes('unlock automatically')&&lock.includes('Show Hint')&&lock.includes('Forgot PIN'));
 assert.equal(a.el('hs').textContent,'');
 assert(!lock.includes('Sample Employee'));
 await r('submitUnlock()');equal(a,'lockTries',0);assert(a.el('unlockError').textContent.includes('6–8'));
 // The old PIN length is unknown until first successful verification. A
 // prefix schedules a delayed check, but continuing entry cancels it.
 r("pinKey('0');pinKey('1');pinKey('2');pinKey('3');pinKey('4');pinKey('5')");
 assert.equal(a.el('unlockPassword').value,'012345');assert.equal(a.haptics(),6);assert.notEqual(r('autoPinTimer'),null);
 r("pinKey('back')");assert.equal(a.el('unlockPassword').value,'01234');assert.equal(r('autoPinTimer'),null);
 r("pinKey('clear')");assert.equal(a.el('unlockPassword').value,'');
 const key=k=>a.events.keydown({key:k,target:{tagName:'BODY'},preventDefault(){}});
 // Enter the last digit through the same keypad handler (no unlock button).
 for(const digit of pin.slice(0,-1))key(digit);
 await r("pinKey('7')");equal(a,'appLocked',false);
 equal(a,'pinRecord.digits',8);assert.equal(JSON.parse(a.store.get(P)).digits,8);assert.equal(JSON.parse(a.store.get(P)).hash,verifier.hash);
 assert.equal(a.haptics(),16);
 assert(a.el('hs').textContent.includes('Gross Salary ('+currentYear+')'));assert(a.el('hs').textContent.includes('৳ 32,000.00'));
 // Current salary stays tied to the actual calendar year and updates as Settings save.
 r("sy("+currentYear+");saveGross({value:'35000'})");assert(a.el('hs').textContent.includes('৳ 35,000.00'));
 r("sy("+(currentYear-1)+")");assert(a.el('hs').textContent.includes('৳ 35,000.00'));
 // Restore fixture amount for subsequent data-preservation assertions.
 r("sy("+currentYear+");saveGross({value:'32000'})");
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
 await back();assert.equal(a.exits(),1);equal(a,'appLocked',true);assert(!a.el('v').innerHTML.includes('Sample Employee'));assert.equal(a.el('hs').textContent,'');assert.equal(a.store.get(K),original);
 r('toggleHint()');equal(a,'showHint',true);await back();equal(a,'showHint',false);assert.equal(a.exits(),1);
 await back();assert.equal(a.exits(),2);
 // Cancel PIN grant with Android back; cannot set a new PIN without verification.
 r("pinGrant={kind:'reset',until:Date.now()+10000};renderAppLock()");const prior=a.store.get(P);
 await back();equal(a,'pinGrant',null);equal(a,'appLocked',true);assert.equal(a.store.get(P),prior);assert.equal(a.exits(),2);
 // Pending previous-data consent may exit without any restore/erase decision.
 const restore=boot(new Map([[K,original],[P,JSON.stringify(verifier)],[SEEN,'old-release']]));
 restore.el('unlockPassword').value=pin;await restore.run('submitUnlock()');equal(restore,'!!pendingPrevious',true);assert.equal(restore.el('hs').textContent,'');
 await restore.native.backButton();equal(restore,'!!pendingPrevious',true);assert.equal(restore.exits(),1);assert.equal(restore.store.get(K),original);
 // All Data retains all seven quantities and puts bonus amount/note into a separate block.
 const html=r('all()');assert(html.includes('monthly-entry month-tone-1'));assert(html.includes('month-bonus-amount'));assert(html.includes('৳ 33,997.00'));assert(html.includes('৳ 10,79,201.00'));
 assert(html.includes('Eid bonus &lt;check&gt;'));assert(!html.includes('<check>'));assert(!html.includes('<table'));assert(html.includes('OT earnings')&&html.includes('Night bill')&&html.includes('Total earnings')&&html.includes('Salary received'));
 assert(html.includes('Days <b>1</b>')&&html.includes('ON <b>0</b>')&&html.includes('OT hrs <b>3.50</b>'));
 assert(html.includes("go('rec')"));
 // All 12 months have distinct palette classes, including across years.
 const colors=r("appLocked=false;for(let m=1;m<=12;m++){S.mon['2026-'+String(m).padStart(2,'0')]={b:1,r:0,note:'',entered:{}}}all()");
 for(let i=1;i<=12;i++)assert(colors.includes('month-tone-'+i+'"'));
 const css=fs.readFileSync('www/style.css','utf8'),hues=[...css.matchAll(/\.month-tone-(\d+)\{--mh:(\d+)\}/g)].map(m=>m[2]);
 assert.equal(new Set(hues).size,12);
 // Existing 6/7 digit length detection, wrong PIN, and delayed verification cancellation.
 for(const code of ['021234','0212345']){
  const old={...verifier,hash:pbkdf2Sync(code,Buffer.from(salt,'hex'),600000,32,'sha256').toString('hex')};
  const oldStore=new Map([[K,JSON.stringify(fixture)],[P,JSON.stringify(old)],[SEEN,'2.4.2.dev']]);
  const first=boot(oldStore),put=async(a,digits)=>{for(const d of digits)await a.run("pinKey('"+d+"')")};
  await put(first,code);assert(first.run('appLocked'));assert.notEqual(first.run('autoPinTimer'),null);
  first.native.pause();assert.equal(first.run('autoPinTimer'),null);await first.flushAuto();assert(first.run('appLocked'));
  // In the real DOM, rerender clears the input on pause; the fixture emulates it.
  first.el('unlockPassword').value='';first.native.resume();
  await put(first,code);await first.flushAuto();assert.equal(first.run('appLocked'),false);assert.equal(JSON.parse(oldStore.get(P)).digits,code.length);
  const again=boot(oldStore);
  await put(again,'9'.repeat(code.length));assert(again.run('appLocked'));assert.equal(again.run('lockTries'),1);assert.equal(again.el('unlockPassword').value,'');
  await put(again,code);assert.equal(again.run('appLocked'),false);assert.equal(again.run('autoPinTimer'),null);
 }

 console.log('PASS: Android back listener, modal close, tab return, native exit, auto PIN verification (6/7/8 digits), old PIN migration, haptic calls, salary privacy/current year, all 12 month colors, and responsive bonus report.');
})().catch(e=>{console.error(e);process.exitCode=1});
