'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{webcrypto}=require('node:crypto');
const base=fs.readFileSync('www/app.js','utf8');
function boot(store=new Map(),release='2.3.0.dev',confirmChoice=true){
 const els=new Map();
 function el(id){if(!els.has(id)){const cl=new Set();els.set(id,{value:'',textContent:'',innerHTML:'',style:{},classList:{add:x=>cl.add(x),remove:x=>cl.delete(x),contains:x=>cl.has(x),toggle:(x,b)=>b?cl.add(x):cl.delete(x)},focus(){},select(){}})}return els.get(id)}
 const ctx=vm.createContext({console,Date,JSON,Math,Number,Set,Object,Array,TextEncoder,Uint8Array,crypto:webcrypto,localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},document:{getElementById:el,body:el('body'),querySelectorAll:()=>[],execCommand:()=>true},window:{scrollTo:()=>{}},navigator:{},setTimeout:()=>0,clearTimeout:()=>{},confirm:()=>confirmChoice});
 const src=base.replace("const RELEASE='2.3.0.dev';","const RELEASE="+JSON.stringify(release)+";");
 vm.runInContext(src,ctx);
 return {run:s=>vm.runInContext(s,ctx),el,store};
}
const K='ot_tracker_v2',SEEN=K+'_accepted_release',ARCHIVE=K+'_previous_installations';
const sample={cfg:{gross:30000,bp:40,dv:104,conv:20,pf:10,prev:100,name:'Example user'},rec:{'2026-01-01':['16:00','20:00',.5,'g']},mon:{'2026-01':{b:2000,l:100,t:25,r:32900}},gy:{'2026':30000}};
const raw=JSON.stringify(sample);
(async()=>{
 const fresh=boot(),f=fresh.run;
 assert.equal(f('pendingPrevious'),null);assert.equal(f('S.cfg.name'),'');assert.equal(f('S.cfg.designation'),'');
 assert.equal(f('Object.keys(S.rec).length'),0);assert.equal(f('Object.keys(S.mon).length'),0);assert.equal(f('Object.keys(S.gy).length'),0);
 assert.equal(f('S.cfg.dv'),104);assert.equal(fresh.store.get(SEEN),'2.3.0.dev');assert(!fresh.store.has(K));
 // On a same-device update previous records remain untouched and hidden
 // until the user explicitly agrees to restore.
 const store=new Map([[K,raw]]);let old=boot(store);const r=old.run;
 assert.equal(r('!!pendingPrevious'),true);assert.equal(r('S.cfg.name'),'');assert.equal(r('Object.keys(S.rec).length'),0);
 assert.equal(store.get(K),raw);assert(!store.has(SEEN));assert(r("$('v').innerHTML.includes('Restore previous data?')"));
 assert.equal(boot(store).run('!!pendingPrevious'),true);
 r('acceptPrevious()');assert.equal(r('pendingPrevious'),null);assert.equal(r("S.rec['2026-01-01'][2]"),.5);assert.equal(r("S.mon['2026-01'].r"),32900);assert.equal(store.get(K),raw);
 assert.equal(boot(store).run('pendingPrevious'),null);assert.equal(boot(store).run("S.rec['2026-01-01'][2]"),.5);
 assert.equal(boot(store,'2.3.0.8').run('!!pendingPrevious'),true);
 // Rejecting reset confirmation leaves the existing data and the prompt intact.
 const cancelStore=new Map([[K,raw]]),cancel=boot(cancelStore,'2.3.0.dev',false);
 cancel.run('startBlank()');assert.equal(cancel.run('!!pendingPrevious'),true);assert.equal(cancelStore.get(K),raw);assert(!cancelStore.has(ARCHIVE));
 // Explicit blank start archives exact previous bytes before any reset.
 const blankStore=new Map([[K,raw]]),blank=boot(blankStore),b=blank.run;
 b('startBlank()');assert.equal(b('pendingPrevious'),null);assert.equal(b('Object.keys(S.rec).length'),0);assert.equal(b('S.cfg.name'),'');assert.equal(b('S.cfg.designation'),'');
 assert.equal(JSON.parse(blankStore.get(ARCHIVE))[0].raw,raw);
 assert.equal(boot(blankStore).run('pendingPrevious'),null);
 // Manual recovery of the archive restores previous records.
 b('recoverPrevious()');b('previewArchived(0)');assert.equal(b('pendingRestore.cfg.name'),'Example user');b('applyRestore()');assert.equal(b("S.rec['2026-01-01'][2]"),.5);
 // Already-empty data, not consent-worthy.
 const seed=JSON.stringify(f('S'));assert.equal(boot(new Map([[K,seed]])).run('pendingPrevious'),null);
 // Password protection is retained through a build update and prevents unauthorized consent.
 const protectedStore=new Map([[K,raw]]),p=boot(protectedStore);
 p.run('acceptPrevious();openPasswordSettings()');p.el('authNew').value='TestPassword1';p.el('authConfirm').value='TestPassword1';await p.run('submitAuth()');
 const newer=boot(protectedStore,'2.3.0.99'),n=newer.run;
 assert.equal(n('!!pendingPrevious'),true);n('acceptPrevious()');assert.equal(n('authMode'),'verify');assert.equal(n('Object.keys(S.rec).length'),0);
 newer.el('authCurrent').value='incorrect';await n('submitAuth()');assert.equal(n('!!pendingPrevious'),true);assert.equal(protectedStore.get(SEEN),'2.3.0.dev');
 newer.el('authCurrent').value='TestPassword1';await n('submitAuth()');assert.equal(n('pendingPrevious'),null);assert.equal(n("S.rec['2026-01-01'][2]"),.5);assert.equal(protectedStore.get(SEEN),'2.3.0.99');
 assert.equal(n('validVerifier(authRecord)'),true);
 console.log('PASS: blank fresh install, previous-data consent, no write before consent, cancellation, per-build prompt, archived fresh start, archive recovery, empty-seed handling, and password-protected startup restore.');
})().catch(e=>{console.error(e);process.exitCode=1});
