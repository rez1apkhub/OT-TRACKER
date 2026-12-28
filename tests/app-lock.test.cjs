'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{webcrypto,pbkdf2Sync}=require('node:crypto');
const source=fs.readFileSync('www/app.js','utf8'),K='ot_tracker_v2',P=K+'_pin_v2',OLD=K+'_password_v1',L=K+'_app_lock_v1',F=K+'_app_lock_attempts_v1',SEEN=K+'_accepted_release';
function boot(store=new Map(),{release='2.4.2.dev',nativeAvailable=true,verify=async()=>({verified:true})}={}){
 const els=new Map(),events={},native={},win={};
 function el(id){if(!els.has(id)){const cl=new Set();els.set(id,{value:'',textContent:'',innerHTML:'',style:{},classList:{add:x=>cl.add(x),remove:x=>cl.delete(x),contains:x=>cl.has(x),toggle:(x,b)=>b?cl.add(x):cl.delete(x)},focus(){},select(){}})}return els.get(id)}
 const document={visibilityState:'visible',getElementById:el,body:el('body'),querySelectorAll:()=>[],execCommand:()=>true,addEventListener:(e,f)=>events[e]=f};
 let verifyImpl=verify;
 const window={scrollTo(){},addEventListener:(e,f)=>win[e]=f,Capacitor:{isNativePlatform:()=>nativeAvailable,getPlatform:()=>nativeAvailable?'android':'web',registerPlugin:n=>{assert.equal(n,'DeviceSecurity');return {verify:()=>verifyImpl()}},Plugins:{App:{addListener:(e,f)=>{native[e]=f;return Promise.resolve({remove(){}})}}}}};
 const ctx=vm.createContext({console,Date,JSON,Math,Number,Set,Object,Array,TextEncoder,Uint8Array,crypto:webcrypto,localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},document,window,navigator:{},setTimeout:()=>0,clearTimeout:()=>{},confirm:()=>true});
 vm.runInContext(source.replace("const RELEASE='2.4.2.dev';","const RELEASE="+JSON.stringify(release)+";"),ctx);
 return {run:s=>vm.runInContext(s,ctx),el,store,document,events,native,win,setVerify:f=>verifyImpl=f};
}
const testUser={schema:3,cfg:{name:'Private Example',designation:'Operator',gross:32000,bp:45,dv:104},rec:{'2026-01-01':['16:00','20:00',.5,'g']},mon:{'2026-01':{b:1000,r:33200}},gy:{'2026':32000}};
async function unlock(a,pin){a.el('unlockPassword').value=pin;await a.run('submitUnlock()')}
async function newPin(a,pin,confirmation=pin,hint='My clue'){a.el('newPin').value=pin;a.el('confirmPin').value=confirmation;a.el('newHint').value=hint;await a.run('submitNewPin()')}
const eq=(a,e,v)=>assert.equal(a.run(e),v,e);
(async()=>{
 const fresh=boot(),r=fresh.run,pin='012345';
 eq(fresh,'appLocked',true);eq(fresh,'pinRecord',null);assert(!fresh.el('nav').innerHTML);
 await newPin(fresh,pin);assert(!fresh.store.has(P)); // no verified grant
 assert(fresh.el('v').innerHTML.includes('Verify Device Security'));
 fresh.setVerify(async()=>({verified:false}));await r('beginDeviceVerification()');eq(fresh,'pinGrant',null);assert(!fresh.store.has(P));
 fresh.setVerify(async()=>{throw Object.assign(Error('no lock'),{code:'NO_SCREEN_LOCK'})});await r('beginDeviceVerification()');
 assert(fresh.el('v').innerHTML.includes('Enable a secure Screen Lock'));eq(fresh,'appLocked',true);
 fresh.setVerify(async()=>({verified:true}));await r('beginDeviceVerification()');eq(fresh,"pinGrant.kind",'setup');
 await newPin(fresh,'abcdef');assert(!fresh.store.has(P));
 await newPin(fresh,'12345');assert(!fresh.store.has(P));
 await newPin(fresh,'123456789');assert(!fresh.store.has(P));
 await newPin(fresh,pin,'111111');assert(!fresh.store.has(P));
 await newPin(fresh,pin,pin,'Hint '+pin);assert(!fresh.store.has(P));
 await newPin(fresh,pin,pin,'<my clue>');eq(fresh,'appLocked',false);eq(fresh,'pinRecord.v',2);eq(fresh,'pinRecord.digits',6);assert(!fresh.store.get(P).includes(pin));assert(fresh.store.get(P).includes('<my clue>'));
 // Always locked on launch, and migration consent is not revealed before opening lock.
 const stored=new Map(fresh.store);stored.set(K,JSON.stringify(testUser));stored.set(SEEN,'old.build');
 const a=boot(stored),q=a.run;eq(a,'appLocked',true);eq(a,'!!pendingPrevious',true);
 assert(!a.el('v').innerHTML.includes('Private Example'));assert(!a.el('v').innerHTML.includes('Restore previous data?'));
 q("acceptPrevious();bk();go('rec')");eq(a,'!!pendingPrevious',true);eq(a,'backupText()','');
 q('toggleHint()');assert(a.el('v').innerHTML.includes('&lt;my clue&gt;'));q('toggleHint()');assert(!a.el('v').innerHTML.includes('&lt;my clue&gt;'));
 await unlock(a,'999999');eq(a,'appLocked',true);await unlock(a,pin);eq(a,'appLocked',false);assert(a.el('v').innerHTML.includes('Restore previous data?'));
 q('acceptPrevious()');eq(a,'S.cfg.name','Private Example');
 q("YR=2026;M=1;saveSalary('r',34100);saveBonusNote('Bonus note');saveParam('bp',{value:'40'},0,100);bk()");
 eq(a,'S.mon["2026-01"].r',34100);eq(a,'S.cfg.bp',40);assert(!a.el('bk').value.includes('iterations'));
 assert(!a.el('bk').value.includes('<my clue>'));
 const before=stored.get(K),pinBefore=stored.get(P);
 q("previewRestore(S)");a.native.pause();eq(a,'appLocked',true);eq(a,'pendingRestore',null);assert(!a.el('v').innerHTML.includes('Private Example'));
 a.native.resume();await unlock(a,pin);eq(a,'appLocked',false);
 a.native.pause();a.native.resume();a.el('unlockPassword').value=pin;const inFlight=q('submitUnlock()');a.native.pause();a.native.resume();await inFlight;eq(a,'appLocked',true);
 a.document.visibilityState='hidden';a.events.visibilitychange();a.document.visibilityState='visible';a.events.visibilitychange();
 for(let i=0;i<5;i++)await unlock(a,'999999');assert(q('lockRetrySeconds()')>0);
 const resumed=boot(stored);await unlock(resumed,pin);eq(resumed,'appLocked',true);assert(resumed.run('lockRetrySeconds()')>0);
 // Native verification cancellation never changes the PIN or business records.
 resumed.setVerify(async()=>{throw Error('cancelled')});await resumed.run('beginDeviceVerification()');
 eq(resumed,'pinGrant',null);assert.equal(stored.get(P),pinBefore);assert.equal(stored.get(K),before);
 // Device verification may span real pause/visibility/resume events. No grant or data while hidden.
 let complete;resumed.setVerify(()=>new Promise(resolve=>complete=resolve));
 const verifying=resumed.run('beginDeviceVerification()');resumed.native.pause();resumed.document.visibilityState='hidden';resumed.events.visibilitychange();
 complete({verified:true});await verifying;eq(resumed,'pinGrant',null);eq(resumed,'appLocked',true);
 resumed.native.resume();eq(resumed,'pinGrant',null);resumed.document.visibilityState='visible';resumed.events.visibilitychange();eq(resumed,'pinGrant.kind','reset');
 await newPin(resumed,'87654321','87654321','Replacement clue');eq(resumed,'appLocked',false);assert.equal(stored.get(K),before);assert.notEqual(stored.get(P),pinBefore);assert(!stored.get(P).includes('87654321'));
 // Changing PIN/hint requires current PIN, not a separate internal action password.
 resumed.run("go('set');openPinSettings()");await unlock(resumed,pin);eq(resumed,'pinGrant',null);await unlock(resumed,'87654321');eq(resumed,'pinGrant.kind','change');
 resumed.native.pause();resumed.native.resume();eq(resumed,'pinGrant',null);await newPin(resumed,'222222');eq(resumed,'appLocked',true);
 await unlock(resumed,'87654321');eq(resumed,'appLocked',false);resumed.run('openPinSettings()');await unlock(resumed,'87654321');await newPin(resumed,'222222','222222','New hint');
 eq(resumed,'appLocked',false);const newRecord=stored.get(P);
 resumed.run('previewRestore(S);applyRestore()');assert.equal(stored.get(P),newRecord);
 // Legacy edit-only and launch password upgrade: old record retained until replacement succeeds.
 const salt='a'.repeat(32),oldPass='OldPassword2026';
 const oldVerifier={v:1,iterations:600000,salt,hash:pbkdf2Sync(oldPass,Buffer.from(salt,'hex'),600000,32,'sha256').toString('hex')};
 const oldStore=new Map([[K,JSON.stringify(testUser)],[OLD,JSON.stringify(oldVerifier)],[L,'0']]),old=boot(oldStore);
 eq(old,'appLocked',true);eq(old,'legacyVerifier.v',1);
 await unlock(old,'bad');eq(old,'pinGrant',null);assert(oldStore.has(OLD));
 await unlock(old,oldPass);eq(old,'pinGrant.kind','setup');assert(oldStore.has(OLD));await newPin(old,'777777');eq(old,'appLocked',false);assert(!oldStore.has(OLD));assert(!oldStore.has(L));assert.equal(oldStore.get(K),JSON.stringify(testUser));
 old.run('acceptPrevious()');eq(old,'S.cfg.name','Private Example');
 // Missing/corrupt verifier and absent native plugin fail closed, not an insecure web fallback.
 const broken=boot(new Map([[K,JSON.stringify(testUser)],[P,'bad']]),{nativeAvailable:false});await broken.run('beginDeviceVerification()');
 eq(broken,'pinGrant',null);eq(broken,'appLocked',true);assert(!broken.el('v').innerHTML.includes('Private Example'));
 const page=boot(new Map(stored));let finish;page.setVerify(()=>new Promise(resolve=>finish=resolve));const pending=page.run('beginDeviceVerification()');
 page.win.pagehide();finish({verified:true});await pending;eq(page,'pinGrant',null);
 // Device-granted reset cannot be used after backgrounding before commit.
 page.setVerify(async()=>({verified:true}));await page.run('beginDeviceVerification()');page.native.pause();page.native.resume();await newPin(page,'333333');assert.equal(page.store.get(P),newRecord);
 assert(resumed.run('recoveryInstructions().includes("বাংলা নির্দেশনা")'));assert(resumed.run('recoveryInstructions().includes("English instructions")'));
 console.log('PASS: mandatory 6–8 digits, hint escaping, native-only setup/reset, cancel/no-screen-lock failure, visibility and resume, throttling, upgrade migration, unchanged data, PIN change and backup isolation.');
})().catch(e=>{console.error(e);process.exitCode=1});
