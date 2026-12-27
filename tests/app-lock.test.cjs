'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{webcrypto}=require('node:crypto');
const source=fs.readFileSync('www/app.js','utf8'),K='ot_tracker_v2',P=K+'_password_v1',L=K+'_app_lock_v1',F=K+'_app_lock_attempts_v1',SEEN=K+'_accepted_release';
function boot(store=new Map(),release='2.3.0.dev'){
 const els=new Map(),events={},native={},win={};
 function el(id){if(!els.has(id)){const cl=new Set();els.set(id,{value:'',textContent:'',innerHTML:'',style:{},classList:{add:x=>cl.add(x),remove:x=>cl.delete(x),contains:x=>cl.has(x),toggle:(x,b)=>b?cl.add(x):cl.delete(x)},focus(){},select(){}})}return els.get(id)}
 const document={visibilityState:'visible',getElementById:el,body:el('body'),querySelectorAll:()=>[],execCommand:()=>true,addEventListener:(e,f)=>events[e]=f};
 const window={scrollTo(){},addEventListener:(e,f)=>win[e]=f,Capacitor:{Plugins:{App:{addListener:(e,f)=>{native[e]=f;return Promise.resolve({remove(){}})}}}}};
 const ctx=vm.createContext({console,Date,JSON,Math,Number,Set,Object,Array,TextEncoder,Uint8Array,crypto:webcrypto,localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},document,window,navigator:{},setTimeout:()=>0,clearTimeout:()=>{},confirm:()=>true});
 vm.runInContext(source.replace("const RELEASE='2.3.0.dev';","const RELEASE="+JSON.stringify(release)+";"),ctx);
 return {run:s=>vm.runInContext(s,ctx),el,store,document,events,native,win};
}
const testUser={schema:3,cfg:{name:'Private Example',designation:'Operator',gross:32000,bp:45,dv:104},rec:{'2026-01-01':['16:00','20:00',.5,'g']},mon:{'2026-01':{b:1000,r:33200}},gy:{'2026':32000}};
async function unlock(a,password){a.el('unlockPassword').value=password;await a.run('submitUnlock()')}
async function auth(a,password){a.el('authCurrent').value=password;await a.run('submitAuth()')}
(async()=>{
 const fresh=boot(),r=fresh.run,pw='PrivatePass2026';
 assert.equal(r('appLocked'),false);assert.equal(r('authRecord'),null);
 r('setAppLock(true)');assert.equal(r('authMode'),'set');
 fresh.el('authNew').value=pw;fresh.el('authConfirm').value='wrong';await r('submitAuth()');
 assert.equal(r('appLocked'),false);assert(!fresh.store.has(L));
 fresh.el('authConfirm').value=pw;await r('submitAuth()');assert.equal(r('appLocked'),true);
 assert.equal(fresh.store.get(L),'1');assert(r('validVerifier(authRecord)'));assert(!fresh.store.get(P).includes(pw));
 await unlock(fresh,'wrong');assert.equal(r('appLocked'),true);assert.equal(fresh.el('unlockError').textContent,'Incorrect password.');
 await unlock(fresh,pw);assert.equal(r('appLocked'),false);
 // Upgrade keeps data/private password/lock state, but does not show previous data before unlock.
 const stored=new Map(fresh.store);stored.set(K,JSON.stringify(testUser));stored.set(SEEN,'prior.version');
 const a=boot(stored),q=a.run;
 assert.equal(q('appLocked'),true);assert.equal(q('!!pendingPrevious'),true);
 assert(!a.el('v').innerHTML.includes('Restore previous data?'));assert(!a.el('v').innerHTML.includes('Private Example'));assert.equal(a.el('nav').innerHTML,'');
 q("go('rec');acceptPrevious();bk();");assert.equal(q('appLocked'),true);assert.equal(q('!!pendingPrevious'),true);assert.equal(a.el('bk').value,'');
 await unlock(a,pw);assert.equal(q('appLocked'),false);assert(a.el('v').innerHTML.includes('Restore previous data?'));
 q('acceptPrevious()');assert.equal(q('authMode'),'verify');await auth(a,pw);assert.equal(q("S.cfg.name"),'Private Example');
 assert.equal(q("S.rec['2026-01-01'][2]"),.5);
 // Immediate manual and native/visibility locking; open modal and pending restore discarded.
 q("go('set');previewRestore(S);saveParam('bp',{value:'40'},0,100)");
 assert.equal(q('authMode'),'verify');assert.equal(q('!!pendingRestore'),true);
 a.native.appStateChange({isActive:false});
 assert.equal(q('appLocked'),true);assert.equal(q('authMode'),'');assert.equal(q('pendingRestore'),null);assert.equal(a.el('sh').innerHTML,'');
 assert(!a.el('v').innerHTML.includes('Private Example'));assert(!a.el('hn').textContent.includes('Private Example'));
 q('applyRestore()');assert.equal(q('S.cfg.bp'),45);await unlock(a,pw);
 // Pending verification must not unlock after a background transition.
 a.native.pause();a.el('unlockPassword').value=pw;const inFlight=q('submitUnlock()');a.native.resume();await inFlight;
 assert.equal(q('appLocked'),true);await unlock(a,pw);
 a.document.visibilityState='hidden';a.events.visibilitychange();assert.equal(q('appLocked'),true);a.document.visibilityState='visible';await unlock(a,pw);
 a.win.pagehide();assert.equal(q('appLocked'),true);
 for(let i=0;i<5;i++)await unlock(a,'wrong');
 assert(q('lockRetrySeconds()')>0);await unlock(a,pw);assert.equal(q('appLocked'),true);
 // Cooldown survives a new process; correct password is blocked until timeout.
 const resumed=boot(stored),v=resumed.run;
 assert(v('lockRetrySeconds()')>0);await unlock(resumed,pw);assert.equal(v('appLocked'),true);
 v('lockUntil=Date.now()-1');await unlock(resumed,pw);assert.equal(v('appLocked'),false);
 assert.equal(JSON.parse(stored.get(F)).tries,0);
 v('go("set");setAppLock(false)');assert.equal(v('authMode'),'verify');await auth(resumed,'wrong');assert.equal(v('appLockOn'),true);await auth(resumed,pw);
 assert.equal(stored.get(L),'0');assert.equal(v('appLocked'),false);assert(v('validVerifier(authRecord)'));
 // Disable affects opening only; old password remains required for edits/backup.
 resumed.native.pause();assert.equal(v('appLocked'),false);v('bk()');assert.equal(v('authMode'),'verify');v('closeAuth()');
 assert.equal(boot(stored).run('appLocked'),false);
 // Existing edit-only password users can enable app lock only with correct password.
 const legacyStore=new Map([[P,stored.get(P)],[K,stored.get(K)],[SEEN,'2.3.0.dev']]);
 const legacy=boot(legacyStore);assert.equal(legacy.run('appLocked'),false);
 legacy.run('setAppLock(true)');await auth(legacy,'wrong');assert.equal(legacy.run('appLockOn'),false);await auth(legacy,pw);assert.equal(legacy.run('appLocked'),true);
 // Lock metadata isn't part of backup and cannot be reset by restoring data.
 await unlock(legacy,pw);const data=legacy.run('backupText()');assert(!data.includes('app_lock'));assert(!data.includes('iterations'));assert(!data.includes(pw));
 legacy.run('previewRestore(S);applyRestore()');assert.equal(legacyStore.get(L),'1');
 // Corrupt verifier with enabled lock fails closed instead of revealing records.
 const broken=boot(new Map([[K,JSON.stringify(testUser)],[SEEN,'2.3.0.dev'],[L,'1'],[P,'bad']]));
 assert.equal(broken.run('appLocked'),true);assert(broken.el('v').innerHTML.includes('verification is unavailable'));assert(!broken.el('v').innerHTML.includes('Private Example'));
 console.log('PASS: opt-in setup; password validation; launch/upgrade privacy; native resume/visibility/manual lock; canceled in-flight auth; persistent retry cooldown; protected disable; backup isolation; corrupt verifier fails closed.');
})().catch(e=>{console.error(e);process.exitCode=1});
