'use strict';
const K='ot_tracker_v2', SAFETY=K+'_before_restore', AUTH_KEY=K+'_password_v1';
const APP_LOCK_KEY=K+'_app_lock_v1', LOCK_ATTEMPTS_KEY=K+'_app_lock_attempts_v1';
const RELEASE='2.4.2.dev';
const RELEASE_SEEN=K+'_accepted_release', ARCHIVES=K+'_previous_installations';
const MN=['January','February','March','April','May','June','July','August','September','October','November','December'], DN=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const DESIGNATIONS=['Trainee','Helper','Asst. Operator','Operator','Senior Operator','Coordinator','Sr. Coordinator','Sub-Assistant Engineer','Asst. Engineer','Sr. Asst. Engineer','Jr. Officer','Assistant Officer','Officer','Sr. Officer','Executive Officer','Sr. Executive Officer'];
const INTERVALS=[['breakfast','Breakfast',20],['lunch','Lunch & Zuhr prayer',40],['evening','Evening snacks',30],['dinner','Dinner',30],['midnight','Midnight snacks',30],['morning','Morning snacks',30]];
const SEED={schema:3,cfg:{name:'',designation:'',gross:0,bp:40,dv:104,conv:0,pf:10,prev:0,duty:8,nextDuty:8,onStart:'07:00',onEnd:'07:15',nightBill:0,nightPay:'next',intervals:Object.fromEntries(INTERVALS.map(([k,,v])=>[k,v]))},rec:{},mon:{},gy:{}};
const clone=x=>JSON.parse(JSON.stringify(x)),obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const validTime=s=>typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const numeric=(x,min=0,max=1e12)=>x!==null&&x!==''&&Number.isFinite(Number(x))&&Number(x)>=min&&Number(x)<=max;
const norm=(v,d,min=0,max=1e12)=>numeric(v,min,max)?+v:d;
const money=v=>Math.round((v+Number.EPSILON)*100)/100;
const fmt=(x,d=2)=>(Number(x)||0).toLocaleString('en-IN',{minimumFractionDigits:d,maximumFractionDigits:d});
const cash=x=>'৳ '+fmt(x);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=id=>document.getElementById(id),pad=n=>String(n).padStart(2,'0');
const tm=t=>+t.slice(0,2)*60+ +t.slice(3);
const mk=(m,y=YR)=>y+'-'+pad(m);
const dateStr=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const todayS=()=>dateStr(new Date());
const nextDate=d=>{const t=new Date(d+'T12:00:00');t.setDate(t.getDate()+1);return dateStr(t)};
const wd=d=>new Date(d+'T12:00:00').getDay();
const defT=d=>wd(d)===5?'f':wd(d)===6?'s':'g';
const nt=(t,d)=>t==='h'?(wd(d)===5?'f':'s'):['g','f','s'].includes(t)?t:defT(d);
const dayLabel=t=>t==='g'?'General day':t==='f'?'Holiday · Friday':'Holiday · Sat/Govt.';
const defaultsFor=d=>{const i=DESIGNATIONS.indexOf(d);return i<0?null:{bp:i<11?45:40,dv:104,nightBill:i<7?200:i<11?250:350}};
/* Compatible with old cfg/rec/mon/gy payloads. Regular records retain their arrays.
   ON records extend the array: [start,end,breakHours,dayType,'on',nextDayType].
   Saved ON entries use current Settings for schedule/interval/duty/night bill, consistently across views. */
function migrate(raw){
 if(!obj(raw)||!obj(raw.cfg)||!obj(raw.rec))throw Error('Backup must contain settings and daily records.');
 if(raw.schema!==undefined&&(+raw.schema>3||!numeric(raw.schema,0,3)))throw Error('Unsupported backup version.');
 const s=clone(raw),c=s.cfg,base=SEED.cfg;
 if(s.mon!==undefined&&!obj(s.mon)||s.gy!==undefined&&!obj(s.gy))throw Error('Invalid salary data.');
 s.mon=s.mon||{};s.gy=s.gy||{};s.schema=3;
 if(!Object.keys(s.gy).length&&numeric(c.gross)&&+c.gross>0)s.gy[2026]=+c.gross;
 for(const [k,v] of Object.entries(s.gy)){if(!/^\d{4}$/.test(k)||!numeric(v))throw Error('Invalid salary year.');s.gy[k]=+v}
 c.name=typeof c.name==='string'?c.name.slice(0,80):'';
 c.designation=DESIGNATIONS.includes(c.designation)?c.designation:'';
 const def=defaultsFor(c.designation)||base;
 for(const k of ['gross','bp','dv','conv','pf','prev','duty','nextDuty','nightBill']){const max=['bp','pf'].includes(k)?100:['duty','nextDuty'].includes(k)?24:1e12;c[k]=norm(c[k],def[k]??base[k],k==='dv'?0.01:0,max)}
 c.nightPay=c.nightPay==='current'?'current':'next';
 c.onStart=validTime(c.onStart)?c.onStart:base.onStart;c.onEnd=validTime(c.onEnd)?c.onEnd:base.onEnd;
 c.intervals=Object.fromEntries(INTERVALS.map(([k,,v])=>[k,norm(c.intervals?.[k],v,0,1440)]));
 for(const [d,r] of Object.entries(s.rec)){if(!validDate(d)||!Array.isArray(r)||r.length<3||!validTime(r[0])||!validTime(r[1])||!numeric(r[2],0,48))throw Error('Invalid OT record: '+d);
  if(r[4]!==undefined&&!['on','regular'].includes(r[4]))throw Error('Unsupported duty type: '+d);
  r[2]=+r[2];r[3]=nt(r[3],d);if(r[4]==='on')r[5]=nt(r[5],nextDate(d));
 }
 for(const [k,v] of Object.entries(s.mon)){if(!obj(v))throw Error('Invalid monthly salary entry.');
  const key=/^\d{4}-(0[1-9]|1[0-2])$/.test(k)?k:/^(0?[1-9]|1[0-2])$/.test(k)?mk(+k,2026):null;
  if(!key)throw Error('Invalid month: '+k);
  for(const f of ['b','l','t','r']){if(v[f]!==undefined&&!numeric(v[f],-1e12))throw Error('Invalid salary amount.');v[f]=Number(v[f])||0}
  v.note=typeof v.note==='string'?v.note.slice(0,500):'';
  const marked=obj(v.entered)?v.entered:{};
  v.entered=Object.fromEntries(['b','l','t','r','note'].filter(f=>marked[f]===true||(f==='note'?!!v.note:!!v[f])).map(f=>[f,true]));
  if(key!==k){if(s.mon[key])throw Error('Duplicate month: '+key);s.mon[key]=v;delete s.mon[k]}
 }
 return s;
}
// This seed is intentionally generic; no employee data is bundled with the APK.
function hasPreviousData(s){
 return !!(Object.keys(s.rec).length||Object.keys(s.gy).length||
  Object.values(s.mon).some(a=>a.b||a.l||a.t||a.r||a.note||Object.keys(a.entered||{}).length)||
  Object.keys(SEED.cfg).some(k=>k==='intervals'?INTERVALS.some(([id])=>s.cfg.intervals[id]!==SEED.cfg.intervals[id]):s.cfg[k]!==SEED.cfg[k]));
}
let S=clone(SEED),startupError='',pendingPrevious=null;
function markReleaseSeen(){try{localStorage.setItem(RELEASE_SEEN,RELEASE);return true}catch(e){return false}}
try{
 const raw=localStorage.getItem(K),seen=localStorage.getItem(RELEASE_SEEN);
 if(raw){
  const candidate=migrate(JSON.parse(raw));
  if(seen!==RELEASE&&hasPreviousData(candidate))pendingPrevious={raw,data:candidate};
  else{S=candidate;if(seen!==RELEASE)markReleaseSeen()}
 }else if(seen!==RELEASE)markReleaseSeen();
}catch(e){startupError='Existing data could not be read. Original data was not overwritten. Restore a valid backup.'}
let locked=!!startupError;
function commit(next=S){if(appLocked){return false}if(locked||pendingPrevious){toast('Restore a valid backup before making changes.');return false}try{localStorage.setItem(K,JSON.stringify(next));S=next;return true}catch(e){toast('Storage unavailable. Changes were not saved.');return false}}
function update(fn){const n=clone(S);fn(n);return commit(n)}
const now=new Date();let YR=now.getFullYear(),M=now.getMonth()+1,tab='home',ed=null,DT='g',NT='g',MODE='regular',CUR=[];
const ready=()=>DESIGNATIONS.includes(S.cfg.designation);
const gr=(y=YR)=>{for(const k of Object.keys(S.gy).map(Number).filter(k=>k<=y).sort((a,b)=>b-a))return +S.gy[k];return +S.cfg.gross||0};
const basic=(y=YR)=>gr(y)*S.cfg.bp/100;
const rate=(y=YR)=>money(basic(y)/S.cfg.dv);
const fixed=(y=YR)=>money(S.cfg.conv+basic(y)*S.cfg.pf/100);
const hrs=(s,e,i)=>{let a=tm(e)-tm(s);if(a<0)a+=1440;return Math.max(0,(a-(+i||0)*60)/60)};
const onBreak=()=>Object.values(S.cfg.intervals).reduce((a,v)=>a+v,0);
function onCalc(current,next){
 const duration=1440+tm(S.cfg.onEnd)-tm(S.cfg.onStart),interval=onBreak(),ded=(current==='g'?S.cfg.duty*60:0)+(next==='g'?S.cfg.nextDuty*60:0);
 return {duration,interval,ded,hours:Math.max(0,(duration-interval-ded)/60)};
}
const isON=r=>r?.[4]==='on';
const recHours=(r,d)=>isON(r)?onCalc(nt(r[3],d),nt(r[5],nextDate(d))).hours:hrs(r[0],r[1],r[2]);
function recs(m,y=YR){return Object.keys(S.rec).filter(d=>d.startsWith(mk(m,y))).sort()}
function stats(m,y=YR){let hours=0,regular=0,onHours=0,count=0,onCount=0;for(const d of recs(m,y)){const r=S.rec[d],h=recHours(r,d);hours+=h;count++;if(isON(r)){onCount++;onHours+=h}else regular+=h}
 const ot=money(hours*rate(y)),night=money(onCount*S.cfg.nightBill);
 return {hours,regular,onHours,count,onCount,ot,night,total:money(ot+night)};
}
function yrStats(y=YR){const out={hours:0,regular:0,onHours:0,count:0,onCount:0,ot:0,night:0,total:0,received:0};for(let m=1;m<=12;m++){const a=stats(m,y);for(const k of Object.keys(a))out[k]+=a[k];out.received+=+mo(m,y).r||0}return out}
const mo=(m,y=YR)=>S.mon[mk(m,y)]||{b:0,l:0,t:0,r:0,note:'',entered:{}};
const previous=(m,y=YR)=>m>1?stats(m-1,y):stats(12,y-1);
const pOT=(m,y=YR)=>{const p=previous(m,y);return m===1&&y===2026&&!p.count?S.cfg.prev:p.ot};
const paidNight=(m,y=YR)=>S.cfg.nightPay==='current'?stats(m,y).night:previous(m,y).night;
const exp=(m,y=YR)=>{const a=mo(m,y);return money(gr(y)+pOT(m,y)+paidNight(m,y)+a.b-a.l-a.t-fixed(y))};
let toastTimer;function toast(t){const e=$('tg');e.textContent=t;e.style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.style.display='none',3200)}
// Device-only App PIN. No password prompts for ordinary app actions.
// The legacy verifier can be read during upgrade; a successful new PIN write
// supersedes it before removal. Backups and restores never touch these keys.
const AUTH_ITERATIONS=600000;
const PIN_KEY=K+'_pin_v2';
const validPin=p=>typeof p==='string'&&/^[0-9]{6,8}$/.test(p);
function validVerifier(x){return obj(x)&&[1,2].includes(x.v)&&x.iterations===AUTH_ITERATIONS&&typeof x.salt==='string'&&/^[0-9a-f]{32}$/.test(x.salt)&&typeof x.hash==='string'&&/^[0-9a-f]{64}$/.test(x.hash)&&(x.v===1||typeof x.hint==='string'&&x.hint.length<=120)}
let pinRecord=null,legacyVerifier=null,pinFault=false,appLocked=true;
let unlockBusy=false,lockEpoch=0,lockTries=0,lockUntil=0;
let autoPinTimer=null,deviceBridge=null;
let pinGrant=null,devicePending=null,changeRequested=false,showHint=false,nativeActive=true;
let lockMessage='',pendingImportText=null;
try{
 const raw=localStorage.getItem(PIN_KEY);
 if(raw!==null){const p=JSON.parse(raw);if(!validVerifier(p)||p.v!==2)throw Error('Invalid PIN');pinRecord=p}
 else{
  const old=localStorage.getItem(AUTH_KEY);
  if(old!==null){const p=JSON.parse(old);if(!validVerifier(p)||p.v!==1)throw Error('Invalid legacy verifier');legacyVerifier=p}
  else if(localStorage.getItem(APP_LOCK_KEY)==='1')throw Error('Old enabled lock has no verifier');
 }
}catch(e){pinFault=true}
try{
 const retry=JSON.parse(localStorage.getItem(LOCK_ATTEMPTS_KEY)||'{}');
 if(Number.isInteger(retry.tries)&&retry.tries>=0)lockTries=Math.min(retry.tries,4);
 if(Number.isFinite(retry.until)&&retry.until>0)lockUntil=retry.until;
}catch(e){}
const toHex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const fromHex=h=>Uint8Array.from(h.match(/../g),x=>parseInt(x,16));
async function passwordHash(password,salt){
 if(!globalThis.crypto?.subtle)throw Error('Secure PIN storage is unavailable on this device.');
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:fromHex(salt),iterations:AUTH_ITERATIONS,hash:'SHA-256'},key,256);
 return toHex(new Uint8Array(bits));
}
async function matchesPassword(password,expected=pinRecord||legacyVerifier){
 if(!expected||!validVerifier(expected))return false;
 const hash=await passwordHash(password,expected.salt);let diff=0;
 for(let i=0;i<hash.length;i++)diff|=hash.charCodeAt(i)^expected.hash.charCodeAt(i);
 return diff===0
}
async function makeVerifier(pin,hint=''){
 if(!validPin(pin))throw Error('Use 6–8 digits (0–9).');
 const salt=toHex(crypto.getRandomValues(new Uint8Array(16)));
 return {v:2,iterations:AUTH_ITERATIONS,salt,hash:await passwordHash(pin,salt),hint,digits:pin.length}
}
// Ordinary editing, backup and restore are available in an already-unlocked session.
function withUnlocked(accept,cancel=()=>{}){if(appLocked){cancel();return}accept()}
function lockRetrySeconds(){return Math.max(0,Math.ceil((lockUntil-Date.now())/1000))}
function saveLockAttempts(){try{localStorage.setItem(LOCK_ATTEMPTS_KEY,JSON.stringify({tries:lockTries,until:lockUntil}))}catch(e){}}
function resetLockAttempts(){lockTries=0;lockUntil=0;saveLockAttempts()}
function foreground(){return nativeActive&&document.visibilityState!=='hidden'}
function pinField(id,label,autocomplete,legacy=false){
 const localPad=id==='unlockPassword'&&!legacy;
 return '<label for="'+id+'">'+label+'</label><input id="'+id+'" class="pin-input" type="password" '+(legacy?'maxlength="128"':localPad?'readonly inputmode="none" maxlength="8" aria-label="App PIN; use the numeric keypad below"':'inputmode="numeric" pattern="[0-9]{6,8}" minlength="6" maxlength="8"')+' autocomplete="'+(localPad?'off':autocomplete)+'" spellcheck="false"'+(localPad?'':' required')+'>'
}
function pinKeypad(){
 return '<div class="pin-keypad" role="group" aria-label="Numeric PIN keypad">'+
 ['1','2','3','4','5','6','7','8','9','clear','0','back'].map(key=>'<button type="button" class="pin-key'+(key==='back'||key==='clear'?' pin-key-action':'')+'" aria-label="'+(key==='back'?'Delete last digit':key==='clear'?'Clear PIN':key)+'" onclick="pinKey(\''+key+'\')">'+(key==='back'?'⌫':key==='clear'?'Clear':key)+'</button>').join('')+'</div>'
}
// Old v2 PIN records did not contain the length. Learn it only after
// a successful hash comparison; never change the PIN, salt, or hash.
function configuredPinLength(record=pinRecord){return [6,7,8].includes(record?.digits)?record.digits:0}
function clearAutoPin(){if(autoPinTimer!==null){clearTimeout(autoPinTimer);autoPinTimer=null}}
function hapticPin(){
 try{
  const bridge=devicePlugin();
  if(bridge?.tapFeedback){Promise.resolve(bridge.tapFeedback()).catch(()=>{});return}
  if(!window.Capacitor?.isNativePlatform?.())globalThis.navigator?.vibrate?.(12)
 }catch(e){}
}
function queueAutoPin(input){
 clearAutoPin();
 const value=input.value,len=configuredPinLength();
 if(!validPin(value)||len&&value.length!==len)return;
 // Established PINs verify on their last digit; unknown legacy lengths get
 // a short idle window at 6/7 digits so longer PINs can be typed normally.
 if(len||value.length===8)return submitUnlock();
 const epoch=lockEpoch;
 autoPinTimer=setTimeout(()=>{
  autoPinTimer=null;
  if(epoch===lockEpoch&&appLocked&&$('unlockPassword')?.value===value)return submitUnlock()
 },1000)
}
function pinKey(key){
 if(!appLocked||!pinRecord||pinGrant||devicePending||unlockBusy||!foreground())return;
 const input=$('unlockPassword'),error=$('unlockError');if(!input)return;
 const wait=lockRetrySeconds();
 if(wait){input.value='';clearAutoPin();if(error)error.textContent='Too many attempts. Try again in '+wait+' seconds.';return}
 const digit=/^[0-9]$/.test(key);
 if(key==='clear')input.value='';
 else if(key==='back')input.value=input.value.slice(0,-1);
 else if(digit&&input.value.length<(configuredPinLength()||8))input.value+=key;
 else return;
 clearAutoPin();
 hapticPin();
 if(error)error.textContent='';
 if(digit)return queueAutoPin(input)
}
function pinKeyboard(e){
 if(!appLocked||!pinRecord||pinGrant||devicePending||unlockBusy||e.ctrlKey||e.altKey||e.metaKey)return;
 if(e.target?.tagName==='TEXTAREA'||e.target?.tagName==='INPUT'&&e.target.id!=='unlockPassword')return;
 if(/^[0-9]$/.test(e.key)){e.preventDefault();pinKey(e.key)}
 else if(e.key==='Backspace'||e.key==='Delete'){e.preventDefault();pinKey(e.key==='Backspace'?'back':'clear')}
 else if(e.key==='Enter'&&e.target?.tagName!=='BUTTON'){e.preventDefault();submitUnlock()}
}
function recoveryInstructions(){return '<div class="recovery-guide"><b>PIN Recovery · বাংলা নির্দেশনা</b><p lang="bn">PIN ভুলে গেলে Show Hint দেখে মনে করার চেষ্টা করুন। মনে না পড়লে Forgot PIN → Verify Device Security চাপুন। ফোনের নিজস্ব Screen Lock (PIN, Pattern, Password বা সমর্থিত Fingerprint) দিয়ে পরিচয় যাচাই করুন। সফল হলে নতুন ৬–৮ সংখ্যার PIN ও Hint সেট করুন। ফোনে Screen Lock চালু থাকতে হবে। কোনো SMS, Internet বা Recovery Code প্রয়োজন নেই। OT ও বেতনের তথ্য অপরিবর্তিত থাকবে। অন্য কেউ ফোনের Screen Lock জানলে বা অনুমোদিত Fingerprint ব্যবহার করতে পারলে তিনিও App PIN reset করতে পারবেন।</p><b>English instructions</b><p>If you forget the App PIN, tap Show Hint. If you cannot recall it, select Forgot PIN → Verify Device Security. Confirm your phone screen lock using your device PIN, pattern, password, or supported fingerprint. After successful verification, set a new 6–8 digit App PIN and hint. A secure phone screen lock must be enabled. No SMS, internet or recovery code is required. Your OT and salary records remain unchanged. Anyone able to authenticate using your device screen lock can also reset your App PIN.</p></div>'}
function renderAppLock(){
 clearAutoPin();hideGrossHeader();
 document.body.classList.remove('home-mode');document.body.classList.add('app-lock-mode');
 $('ys').disabled=true;$('ys').style.display='none';$('ys').innerHTML='';
 $('nav').style.display='none';$('nav').innerHTML='';$('hn').textContent='Private workspace';
 let title,detail,content;
 const keypadMode=!!pinRecord&&!pinGrant&&!devicePending;
 if(pinGrant){
  title=pinGrant.kind==='change'?'Change App PIN':pinGrant.kind==='reset'?'Set a new App PIN':'Create your App PIN';
  detail='Use 6–8 numeric digits. Your data will not change.';
  content='<form onsubmit="event.preventDefault();submitNewPin()" autocomplete="off">'+
    pinField('newPin','New PIN (6–8 digits)','new-password')+pinField('confirmPin','Confirm PIN','new-password')+
    '<label for="newHint">Password hint (optional)</label><input id="newHint" type="text" maxlength="120" autocomplete="off" placeholder="A clue only you understand" value="'+esc(pinRecord?.hint||'')+'"><p class="mu sm">The hint is visible on the lock screen when requested. Do not include the actual PIN.</p>'+
    '<label class="password-show"><input type="checkbox" onchange="togglePinVisibility(this.checked)"> Show PIN</label><p id="unlockError" class="neg auth-error" aria-live="polite">'+esc(lockMessage)+'</p><button id="unlockButton" class="btn unlock-btn" type="submit">Save PIN &amp; continue</button><button class="btn g lock-secondary" type="button" onclick="lockApp()">Cancel</button></form>';
 }else if(devicePending){
  title='Device verification';detail='Confirm your identity in the Android system dialog.';
  content='<p class="mu sm">OT Tracker never reads or stores your phone screen-lock credential.</p><p id="unlockError" class="neg auth-error" aria-live="polite">'+esc(lockMessage)+'</p>';
 }else if(pinRecord||legacyVerifier){
  const legacy=!pinRecord,change=changeRequested&&!legacy;
  title=legacy?'Upgrade your app lock':change?'Confirm your current PIN':'App locked';
  detail=legacy?'Use your previous password once, or verify your device to create a new PIN.':'Enter your PIN to unlock automatically.';
  content='<form onsubmit="event.preventDefault();submitUnlock()" autocomplete="off" class="'+(legacy?'legacy-pin-form':'keypad-form')+'">'+pinField('unlockPassword',legacy?'Previous password':'App PIN · '+(configuredPinLength()||'6–8')+' digits','current-password',legacy)+
   '<label class="password-show"><input type="checkbox" onchange="togglePinVisibility(this.checked)"> Show '+(legacy?'password':'PIN')+'</label><p id="unlockError" class="neg auth-error" aria-live="polite">'+esc(lockMessage||(lockRetrySeconds()?'Try again in '+lockRetrySeconds()+' seconds.':''))+'</p>'+
   (legacy?'':pinKeypad())+
   (legacy?'<button id="unlockButton" class="btn unlock-btn" type="submit">Verify previous password</button>':'')+'</form>'+
   '<div class="lock-recovery-actions">'+(pinRecord?'<button class="btn g lock-secondary" onclick="toggleHint()">'+(showHint?'Hide Hint':'Show Hint')+'</button>':'')+
   '<button class="btn g lock-secondary" onclick="beginDeviceVerification()" aria-label="Forgot PIN, verify device security">Forgot PIN</button></div>'+
   (showHint&&pinRecord?'<div class="pin-hint">'+esc(pinRecord.hint||'No hint was set.')+'</div>':'')+
   (change?'<button class="btn g lock-secondary" onclick="lockApp()">Cancel PIN change</button>':'');
 }else{
  title=pinFault?'Recover your App PIN':'Secure your OT Tracker';
  detail=pinFault?'PIN information could not be read. Your OT and salary data are not erased.':'Set a 6–8 digit App PIN before accessing your records.';
  content='<p class="mu sm">First verify the phone screen lock. If no screen lock is set, enable a PIN, pattern or password in Android Settings and return.</p><p id="unlockError" class="neg auth-error" aria-live="polite">'+esc(lockMessage)+'</p><button class="btn unlock-btn" onclick="beginDeviceVerification()">Verify Device Security</button>';
 }
 $('v').innerHTML='<section class="card blue lock-card'+(keypadMode?' keypad-card':'')+'"><div class="lock-intro"><div class="lock-emblem" aria-hidden="true"><span></span></div><div class="lock-heading"><h2>'+title+'</h2><p class="mu sm">'+detail+'</p></div></div>'+content+'<p class="mu lock-foot">Offline · PIN &amp; device security</p></section>';
 window.scrollTo(0,0)
}
function togglePinVisibility(checked){for(const id of ['unlockPassword','newPin','confirmPin']){const e=$(id);if(e)e.type=checked?'text':'password'}}
function toggleHint(){if(!appLocked||!pinRecord||unlockBusy||devicePending||pinGrant)return;showHint=!showHint;renderAppLock()}
function lockApp(preserveDevice=false){
 appLocked=true;lockEpoch++;unlockBusy=false;pinGrant=null;changeRequested=false;showHint=false;lockMessage='';
 if(!preserveDevice)devicePending=null;
 cl();$('sh').innerHTML='';ed=null;
 clearTimeout(toastTimer);$('tg').textContent='';$('tg').style.display='none';
 renderAppLock()
}
function finishUnlock(){
 clearAutoPin();if(!foreground())return lockApp();
 resetLockAttempts();appLocked=false;pinGrant=null;devicePending=null;changeRequested=false;showHint=false;
 lockEpoch++;unlockBusy=false;lockMessage='';render();
 if(pendingImportText&&!pendingPrevious){const raw=pendingImportText;pendingImportText=null;try{previewRestore(migrate(JSON.parse(raw)))}catch(e){toast('Invalid backup: '+e.message)}}
}
async function submitUnlock(){
 if(!appLocked||unlockBusy||devicePending||pinGrant||(!pinRecord&&!legacyVerifier)||!foreground())return;
 clearAutoPin();
 const input=$('unlockPassword'),error=$('unlockError'),button=$('unlockButton');if(!input||!error)return;
 const wait=lockRetrySeconds();if(wait){input.value='';error.textContent='Too many attempts. Try again in '+wait+' seconds.';return}
 const value=input.value,len=configuredPinLength();
 if(pinRecord&&(!validPin(value)||len&&value.length!==len)){error.textContent='Enter '+(len||'6–8')+' digits.';return}
 if(!value)return;const epoch=lockEpoch,record=pinRecord||legacyVerifier;unlockBusy=true;if(button)button.disabled=true;error.textContent='Verifying…';
 try{
  const ok=await matchesPassword(value,record);
  if(epoch!==lockEpoch||!appLocked||!foreground())return;
  if(!ok){
   lockTries++;
   if(lockTries>=5){lockTries=0;lockUntil=Date.now()+30000;input.value='';error.textContent='Too many attempts. Try again in 30 seconds.'}
   else if(pinRecord&&!len&&value.length<8){
    // On the first unlock after upgrading, allow a longer PIN to be
    // completed. Every failed hash comparison still counts toward cooldown.
    error.textContent='PIN not matched. Add remaining digits or tap Clear to retry.'
   }else{input.value='';error.textContent=pinRecord?'Incorrect PIN.':'Incorrect previous password.'}
   saveLockAttempts();return
  }
  input.value='';
  resetLockAttempts();
  if(!pinRecord){unlockBusy=false;await beginDeviceVerification();return}
  if(!configuredPinLength()){
   const updated={...pinRecord,digits:value.length};
   try{localStorage.setItem(PIN_KEY,JSON.stringify(updated));pinRecord=updated}catch(e){}
  }
  if(changeRequested){pinGrant={kind:'change',until:Date.now()+180000};unlockBusy=false;lockMessage='';renderAppLock();return}
  finishUnlock()
 }catch(e){if(epoch===lockEpoch){input.value='';error.textContent='PIN verification unavailable. Try again.'}}
 finally{if(epoch===lockEpoch){unlockBusy=false;if(button)button.disabled=false}}
}
function devicePlugin(){
 const cap=window.Capacitor;
 if(!cap?.isNativePlatform?.()||cap.getPlatform?.()!=='android')return null;
 if(deviceBridge)return deviceBridge;
 if(typeof cap.registerPlugin==='function')return deviceBridge=cap.registerPlugin('DeviceSecurity');
 return deviceBridge=cap.Plugins?.DeviceSecurity||null
}
function completeDeviceVerification(){
 const request=devicePending;
 if(!request?.verified||!foreground()||!appLocked)return;
 devicePending=null;
 if(Date.now()>request.until){lockMessage='Verification expired. Please try again.';renderAppLock();return}
 pinGrant={kind:request.kind,until:Date.now()+180000};lockMessage='';renderAppLock()
}
async function beginDeviceVerification(){
 if(!appLocked||devicePending||pinGrant||unlockBusy||!foreground())return;
 let bridge;try{bridge=devicePlugin()}catch(e){bridge=null}
 if(!bridge?.verify){lockMessage='Android device verification is unavailable. Open the installed OT Tracker app.';renderAppLock();return}
 const request={kind:pinRecord||pinFault?'reset':'setup',verified:false,until:0};
 lockEpoch++;unlockBusy=false;showHint=false;changeRequested=false;lockMessage='';devicePending=request;renderAppLock();
 try{
  const result=await bridge.verify();
  if(devicePending!==request||!appLocked)return;
  if(result?.verified!==true)throw Error('Device verification was not successful.');
  request.verified=true;request.until=Date.now()+60000;completeDeviceVerification()
 }catch(e){
  if(devicePending!==request)return;
  devicePending=null;lockMessage=e.code==='NO_SCREEN_LOCK'?'Enable a secure Screen Lock in Android Settings, then try again.':'Device verification cancelled or unavailable. Try again.';renderAppLock()
 }
}
async function submitNewPin(){
 if(!appLocked||!pinGrant||unlockBusy||!foreground())return;
 const grant=pinGrant,epoch=lockEpoch,error=$('unlockError'),button=$('unlockButton');
 if(Date.now()>grant.until){lockApp();lockMessage='Verification expired. Please try again.';renderAppLock();return}
 const pin=$('newPin')?.value||'',confirmation=$('confirmPin')?.value||'',hint=String($('newHint')?.value||'').trim();
 if(!validPin(pin)){error.textContent='PIN must contain 6–8 digits (0–9).';return}
 if(pin!==confirmation){error.textContent='PINs do not match.';return}
 if(hint.length>120||hint.includes(pin)){error.textContent='Choose a hint that does not reveal your PIN (max 120 characters).';return}
 unlockBusy=true;button.disabled=true;error.textContent='Saving securely…';
 try{
  const next=await makeVerifier(pin,hint);
  if(epoch!==lockEpoch||pinGrant!==grant||!foreground()||Date.now()>grant.until)return;
  localStorage.setItem(PIN_KEY,JSON.stringify(next));pinRecord=next;legacyVerifier=null;pinFault=false;
  // New record is the sole source of truth; cleanup cannot remove the new verifier.
  try{localStorage.removeItem(AUTH_KEY);localStorage.removeItem(APP_LOCK_KEY)}catch(e){}
  finishUnlock()
 }catch(e){if(epoch===lockEpoch)error.textContent='Could not save PIN. Your previous data and security are unchanged.'}
 finally{if(epoch===lockEpoch){unlockBusy=false;button.disabled=false}}
}
function openPinSettings(){if(appLocked||!pinRecord)return;lockApp();changeRequested=true;renderAppLock()}
function appLockSettings(){
 return '<section class="card violet"><div class="row"><b>App PIN &amp; Security</b><span class="sm pos">Always on</span></div><p class="mu sm">A 6–8 digit App PIN is required whenever opening or returning to the app. No additional password is required for editing, backup or restore.</p><div class="grid"><button class="btn g" onclick="openPinSettings()">Change PIN / hint</button><button class="btn" onclick="lockApp()">Lock now</button></div>'+recoveryInstructions()+'</section>'
}
let backExitBusy=false;
async function exitFromBack(app){
 if(backExitBusy)return;
 backExitBusy=true;
 // Redact all financial information and invalidate any in-flight unlock before exit.
 lockApp();
 try{
  await app.exitApp();
 }catch(e){
  try{await app.minimizeApp?.()}catch(_){}
 }finally{backExitBusy=false}
}
function handleAndroidBack(app){
 // Dialogs have priority; leaving one must not save or apply pending edits.
 if(!appLocked&&$('mod')?.classList.contains('show')){
  cl();$('sh').innerHTML='';ed=null;return;
 }
 if(appLocked){
  if(pinGrant||changeRequested||devicePending){lockApp();return}
  if(showHint){showHint=false;renderAppLock();return}
  return exitFromBack(app)
 }
 // The restore consent and incomplete setup screens have no usable home page.
 if(pendingPrevious||!ready()||locked||tab==='home')return exitFromBack(app);
 go('home')
}
function installAppLockLifecycle(){
 const background=()=>lockApp(!!devicePending);
 const resume=()=>{nativeActive=true;if(devicePending)completeDeviceVerification();else if(!appLocked)lockApp()};
 document.addEventListener?.('keydown',pinKeyboard);
 document.addEventListener?.('visibilitychange',()=>{if(document.visibilityState==='hidden')background();else completeDeviceVerification()});
 window.addEventListener?.('pagehide',()=>lockApp());
 try{
  const app=window.Capacitor?.Plugins?.App;
  if(app?.addListener){
   for(const [event,handler] of [['appStateChange',state=>{if(state.isActive){nativeActive=true;completeDeviceVerification()}else{nativeActive=false;background()}}],['pause',()=>{nativeActive=false;background()}],['resume',resume],['backButton',()=>handleAndroidBack(app)]]){
    Promise.resolve(app.addListener(event,handler)).catch(()=>{})
   }
  }
 }catch(e){}
}
function protectSetting(action,change,after,undo){
 withUnlocked(()=>{if(update(change)){if(after)after()}else if(undo)undo()},undo)
}
function sy(v){YR=+v;M=YR===new Date().getFullYear()?new Date().getMonth()+1:1;render()}
function go(t){if(!ready()||locked)t='set';tab=t;render()}
const years=()=>[...new Set([...Array(16)].map((_,i)=>2025+i).concat([YR,now.getFullYear()],Object.keys(S.gy).map(Number),Object.keys(S.rec).map(d=>+d.slice(0,4)),Object.keys(S.mon).map(d=>+d.slice(0,4))))].sort((a,b)=>a-b);
function hideGrossHeader(){const e=$('hs');if(e){e.textContent='';e.style.display='none'}}
function hn(){
 if(appLocked||pendingPrevious){hideGrossHeader();return}
 $('hn').textContent=[S.cfg.name,S.cfg.designation].filter(Boolean).join(' · ')||'Your overtime & salary';
 const e=$('hs'),year=new Date().getFullYear();
 if(!e)return;
 if(!ready()&&!gr(year)){hideGrossHeader();return}
 e.textContent='Gross Salary ('+year+'): '+cash(gr(year));e.style.display=''
}
function render(){
 if(appLocked){renderAppLock();return}
 document.body.classList.remove('app-lock-mode');$('ys').style.display='';
 if(pendingPrevious){renderStartupConsent();return}
 $('ys').disabled=false;$('nav').style.display='';
 if(!ready()||locked)tab='set';
 document.body.classList.toggle('home-mode',tab==='home');
 $('ys').innerHTML=years().map(y=>'<option '+(y===YR?'selected':'')+'>'+y+'</option>').join('');
 hn();
 $('nav').innerHTML=[['home','⌂','Home'],['rec','▤','Records'],['sal','৳','Salary'],['all','▥','All Data'],['set','⚙','Settings']].map(([id,icon,name])=>'<button '+(tab===id?'class="on" aria-current="page"':'')+((!ready()||locked)&&id!=='set'?' disabled':'')+' onclick="go(\''+id+'\')"><i>'+icon+'</i>'+name+'</button>').join('');
 $('v').innerHTML=({home,rec,sal,all,set})[tab]();window.scrollTo(0,0)
}
function renderStartupConsent(){
 hideGrossHeader();
 const d=pendingPrevious.data;
 document.body.classList.remove('home-mode');
 $('ys').disabled=true;$('nav').style.display='none';$('nav').innerHTML='';$('hn').textContent='Previous data detected';
 $('v').innerHTML='<section class="card teal startup-card"><span class="startup-symbol" aria-hidden="true">↻</span><h2>Restore previous data?</h2><p>Your previous OT Tracker data was found on this device. Do you want to continue with it?</p><div class="grid">'+kpi('OT records',Object.keys(d.rec).length)+kpi('Monthly entries',Object.keys(d.mon).length)+kpi('Salary years',Object.keys(d.gy).length,'sky')+kpi('ON records',Object.values(d.rec).filter(isON).length,'pink')+'</div><button class="btn" onclick="acceptPrevious()">Restore previous data</button><button class="btn g" onclick="startBlank()">Start with blank data</button><p class="mu sm">Starting blank keeps an archived copy on this device. No data will be changed until you choose an option.</p></section>';
 window.scrollTo(0,0)
}
function acceptPrevious(){
 if(!pendingPrevious)return;
 withUnlocked(()=>{
  if(!pendingPrevious)return;
  const previous=pendingPrevious.data;
  if(!markReleaseSeen()){toast('Could not save your choice. Previous data remains unchanged.');return}
  S=previous;pendingPrevious=null;locked=false;startupError='';go(ready()?'home':'set');toast('Previous data restored.')
 })
}
function hasArchives(){try{return !!localStorage.getItem(ARCHIVES)}catch(e){return false}}
function archiveList(){
 const raw=localStorage.getItem(ARCHIVES);
 if(!raw)return [];
 const items=JSON.parse(raw);
 if(!Array.isArray(items)||!items.every(a=>obj(a)&&typeof a.raw==='string'&&typeof a.at==='string'))throw Error('Invalid archive.');
 return items
}
function startBlank(){
 if(appLocked||!pendingPrevious||!confirm('Start with blank data? Your previous data will be archived on this device for later recovery.'))return;
 withUnlocked(()=>{
  if(!pendingPrevious)return;
  try{
   const archives=archiveList(),raw=pendingPrevious.raw;
   if(!archives.some(a=>a.raw===raw))archives.unshift({at:new Date().toISOString(),raw});
   // Save the archive first; never clear the old database if archiving fails.
   localStorage.setItem(ARCHIVES,JSON.stringify(archives));
   localStorage.setItem(K,JSON.stringify(SEED));
  }catch(e){toast('Could not archive or reset data. Previous data was not erased.');return}
  S=clone(SEED);pendingPrevious=null;pendingImportText=null;locked=false;startupError='';markReleaseSeen();go('set');toast('Started with blank data. Previous data is archived.')
 })
}
function recoverPrevious(){
 withUnlocked(()=>{
  try{
   const list=archiveList();if(!list.length)return toast('No previous installation archive found.');
   $('sh').innerHTML='<div class="row"><b>Previous installation archives</b><button class="close" onclick="cl()" aria-label="Close">✕</button></div><p class="mu sm">Choose an archived copy to preview before restoring.</p>'+list.map((a,i)=>{const d=migrate(JSON.parse(a.raw));return '<button class="btn g archive-choice" onclick="previewArchived('+i+')">'+esc(new Date(a.at).toLocaleString())+' · '+Object.keys(d.rec).length+' OT records</button>'}).join('');
   $('mod').classList.add('show')
  }catch(e){toast('Previous installation archive could not be read.')}
 })
}
function previewArchived(i){if(appLocked)return;try{const a=archiveList()[i];if(a)previewRestore(migrate(JSON.parse(a.raw)))}catch(e){toast('Archived backup cannot be restored.')}}
function monthStep(delta){M+=delta;if(M===0){M=12;YR--}if(M===13){M=1;YR++}render()}
function mp(){return '<div class="mp"><button aria-label="Previous month" onclick="monthStep(-1)">‹</button><b class="month">'+MN[M-1]+' '+YR+'</b><button aria-label="Next month" onclick="monthStep(1)">›</button></div>'}
const kpi=(label,value,color='aqua')=>'<div class="kpi '+color+'"><span class="mu sm">'+label+'</span><b>'+value+'</b></div>';
function home(){
 const a=stats(M),y=yrStats(),mm=Array.from({length:12},(_,i)=>stats(i+1)),mx=Math.max(1,...mm.map(x=>x.hours));
 return mp()+'<section class="card teal hero"><div class="row"><div><div class="mu sm">Total earned OT</div><div class="big">'+fmt(a.hours)+' <span class="sm">hrs</span></div></div><div class="rate mu">OT rate / hour<strong>'+cash(rate())+'</strong></div></div>'+
 '<div class="grid three">'+kpi('OT days',a.count,'sky')+kpi('Regular OT',fmt(a.regular)+' h','aqua')+kpi('ON OT',fmt(a.onHours)+' h','pink')+'</div>'+
 '<div class="grid three">'+kpi('ON duties',a.onCount,'pink')+kpi('OT earnings',cash(a.ot),'aqua')+kpi('Night bill',cash(a.night),'amber')+'</div>'+
 '<div class="earnings-total"><span class="sm">Total earnings<br><span class="mu">OT + night bill</span></span><b>'+cash(a.total)+'</b></div></section>'+
 '<section class="card violet chartcard"><div class="row"><b>'+YR+' overview</b><span class="mu sm">Tap a month</span></div><div class="grid">'+kpi('Yearly OT hours',fmt(y.hours),'sky')+kpi('Yearly total earnings',cash(y.total),'pink')+'</div><div class="bars" aria-label="Monthly overtime hours">'+mm.map((x,i)=>'<button class="bar '+(i+1===M?'cur':'')+'" title="'+MN[i]+': '+fmt(x.hours)+' hours" aria-label="'+MN[i]+', '+fmt(x.hours)+' hours" onclick="M='+ (i+1)+';render()"><div class="bartrack" style="--bar-h:'+Math.max(4,x.hours/mx*100)+'%"><i></i><span class="barvalue">'+Number(x.hours.toFixed(2))+'</span></div><small>'+MN[i].slice(0,3)+'</small></button>').join('')+'</div></section>'+
 '<button class="btn action" onclick="openE()">＋ Add overtime</button>'
}
function rec(){
 const a=stats(M),r=recs(M);
 return mp()+'<section class="card teal"><div class="record-hours"><span>Total OT hours</span><strong>'+fmt(a.hours)+' <small>hrs</small></strong></div><div class="grid">'+kpi('OT earnings',cash(a.ot))+kpi('ON duties / OT hours',a.onCount+' / '+fmt(a.onHours),'pink')+kpi('Night bill',cash(a.night),'amber')+'</div><div class="earnings-total"><span>Total earnings</span><b>'+cash(a.total)+'</b></div></section><button class="btn" onclick="openE()" style="margin-bottom:12px">＋ Add overtime</button><section class="card">'+(r.length?r.map(d=>{
 const x=S.rec[d],on=isON(x),ty=nt(x[3],d),n=nt(x[5],nextDate(d));return '<button class="it" onclick="openE(\''+d+'\')"><span class="dt '+(ty!=='g'?'we':'')+'"><b>'+Number(d.slice(8))+'</b><span>'+DN[wd(d)]+'</span></span><span class="info"><b>'+(on?'ON · '+S.cfg.onStart+' – '+S.cfg.onEnd:x[0]+' – '+x[1])+'</b><span class="mu sm">'+(on?(ty==='g'?'General':'Holiday')+' → '+(n==='g'?'General':'Holiday')+' · '+cash(S.cfg.nightBill)+' night bill':dayLabel(ty)+' · break '+x[2]+' h')+'</span></span><span class="pill">'+fmt(recHours(x,d))+' h</span></button>'
 }).join(''):'<p class="mu" style="text-align:center">No overtime recorded.</p>')+'</section>'
}
function salaryInput(k,label){const a=mo(M),v=a.entered?.[k]||a[k]?a[k]:'';return '<label for="sal_'+k+'">'+label+'</label><input id="sal_'+k+'" type="number" inputmode="decimal" step="0.01" value="'+v+'" placeholder="0.00" onchange="saveSalary(\''+k+'\',this.value)">'}
function bonusNote(){const a=mo(M);return '<label for="bonusNote">Bonus / arrear / leave encashment note</label><textarea id="bonusNote" rows="2" maxlength="500" placeholder="e.g. Eid bonus, arrear or leave encashment" onchange="saveBonusNote(this.value)">'+esc(a.note||'')+'</textarea>'}
function monthlyChange(key,k,value){
 const row=S.mon[key],entered=!!(row?.entered?.[k]||row?.[k]);
 if(row&&row[k]===value&&entered)return;
 const apply=()=>{if(update(s=>{const a=s.mon[key]||(s.mon[key]={b:0,l:0,t:0,r:0,note:'',entered:{}});a.entered=a.entered||{};a[k]=value;a.entered[k]=true}))render();else render()};
 withUnlocked(apply,render)
}
function saveSalary(k,v){if(!['b','l','t','r'].includes(k))return;const n=v===''?0:Number(v);if(!numeric(n,-1e12)){toast('Enter a valid amount.');render();return}monthlyChange(mk(M),k,money(n))}
function saveBonusNote(v){monthlyChange(mk(M),'note',String(v).trim().slice(0,500))}
function line(l,v,cls=''){return '<div class="fl"><span>'+l+'</span><b class="'+cls+'">'+v+'</b></div>'}
function sal(){
 const a=mo(M),ex=exp(M),pv=pOT(M),night=paidNight(M),df=a.r?money(a.r-ex):null,yy=yrStats();
 return '<section class="card blue"><div class="mu sm">Total salary received · '+YR+'</div><div class="big">'+cash(yy.received)+'</div></section>'+mp()+
 '<section class="card"><b>Actual salary received · '+MN[M-1]+'</b>'+salaryInput('r','Salary received (৳)')+'</section><section class="card teal"><div class="mu sm">Expected salary</div><div class="big pos">'+cash(ex)+'</div>'+line('Gross salary',cash(gr()))+line('+ '+(M===1?'Dec '+(YR-1):MN[M-2])+' OT paid now',cash(pv),'pos')+line(S.cfg.nightPay==='current'?'+ Current month night bill':'+ Previous month night bill',cash(night),'pos')+line('+ Bonus / arrear',cash(a.b),'pos')+line('− Lunch',cash(a.l),'neg')+line('− Tax',cash(a.t),'neg')+line('− Conveyance + PF',cash(fixed()),'neg')+line('Salary received',a.r?cash(a.r):'—')+(df!==null?line('Difference',cash(df),df<0?'neg':'pos'):'')+'<p class="mu sm">Night bill timing follows your Settings.</p></section><section class="card violet"><b>Other entries · '+MN[M-1]+'</b>'+salaryInput('b','Bonus / arrear / leave encashment')+bonusNote()+salaryInput('l','Lunch deduction')+salaryInput('t','Tax deduction')+'</section>'
}
function all(){
 const ys=[...new Set([YR,...Object.keys(S.rec).map(d=>+d.slice(0,4)),...Object.keys(S.mon).map(k=>+k.slice(0,4))])].sort((a,b)=>b-a);
 const amount=(label,value,cls='')=>'<div class="month-amount '+cls+'"><span>'+label+'</span><strong>'+value+'</strong></div>';
 return ys.map(y=>{
  const t=yrStats(y);
  const rows=Array.from({length:12},(_,i)=>{
   const m=i+1,a=stats(m,y),info=mo(m,y),r=info.r;
   if(!a.count&&!r&&!info.b&&!info.l&&!info.t&&!info.note)return '';
   const bonus=info.b||info.note?'<div class="month-bonus">'+(info.b?'<div class="month-bonus-amount"><span>Bonus / arrear / leave</span><strong>'+cash(info.b)+'</strong></div>':'')+(info.note?'<div class="month-bonus-note">'+esc(info.note)+'</div>':'')+'</div>':'';
   return '<article class="monthly-entry month-tone-'+m+'"><button class="month-open" onclick="YR='+y+';M='+m+';go(\'rec\')" aria-label="Open '+MN[i]+' '+y+' overtime records"><strong>'+MN[i]+'</strong><span aria-hidden="true">›</span></button>'+
    '<div class="month-stats"><span>Days <b>'+a.count+'</b></span><span>ON <b>'+a.onCount+'</b></span><span>OT hrs <b>'+fmt(a.hours)+'</b></span></div>'+
    '<div class="month-amounts">'+amount('OT earnings',cash(a.ot),'month-ot')+amount('Night bill',cash(a.night),'month-night')+amount('Total earnings',cash(a.total),'month-total')+amount('Salary received',r?cash(r):'—','month-received')+'</div>'+bonus+'</article>'
  }).join('');
  return '<section class="card violet year-summary"><div class="row"><b>'+y+'</b><span class="sm mu">'+t.count+' days · '+fmt(t.hours)+' h</span></div><div class="grid" style="margin:8px 0">'+kpi('OT earnings',cash(t.ot))+kpi('Night bill',cash(t.night),'amber')+kpi('Total earnings',cash(t.total),'pink')+kpi('Salary received',cash(t.received),'sky')+'</div>'+(rows?'<div class="monthly-list">'+rows+'</div>':'<p class="mu sm">No entries yet.</p>')+'</section>'
 }).join('')
}
function numberField(k,label,min=0,max=1e12,step='0.01'){
 return '<label for="c_'+k+'">'+label+'</label><input id="c_'+k+'" type="number" inputmode="decimal" step="'+step+'" min="'+min+'" max="'+max+'" value="'+S.cfg[k]+'" onchange="saveParam(\''+k+'\',this,'+min+','+max+')">'
}
function saveParam(k,e,min,max){if(!numeric(e.value,min,max)){toast('Enter a valid '+k+' value.');e.value=S.cfg[k];return}const v=Number(e.value),old=S.cfg[k];if(v!==old)protectSetting('Change calculation parameter',s=>s.cfg[k]=v,refreshRate,()=>e.value=old)}
function refreshRate(){hn();if($('basicLabel'))$('basicLabel').textContent=cash(basic());if($('rateLabel'))$('rateLabel').textContent=cash(rate());if($('onIntervalLabel'))$('onIntervalLabel').textContent=fmt(onBreak()/60)+' hours';if($('onDurationLabel'))$('onDurationLabel').textContent=fmt(onCalc('s','s').duration/60)+' hours'}
function saveGross(e){if(!numeric(e.value)){toast('Enter a valid gross salary.');e.value=gr();return}const y=YR,v=money(+e.value),old=gr(y);if(v!==old||!Object.hasOwn(S.gy,y))protectSetting('Change gross salary',s=>s.gy[y]=v,refreshRate,()=>e.value=old)}
function saveName(e){const v=e.value.trim().slice(0,80),old=S.cfg.name;if(v!==old)protectSetting('Change profile name',s=>s.cfg.name=v,hn,()=>e.value=old)}
function chooseDesignation(e){
 const d=e.value,def=defaultsFor(d);if(!def){e.value=S.cfg.designation;return}if(d===S.cfg.designation)return;
 if(ready()&&!confirm('Change designation and reset Basic %, OT divisor and Night Bill to its defaults? All calculations will update.')){e.value=S.cfg.designation;return}
 const old=S.cfg.designation;protectSetting('Change designation',s=>{s.cfg.designation=d;Object.assign(s.cfg,def)},render,()=>e.value=old)
}
function resetDefaults(){const def=defaultsFor(S.cfg.designation);if(def&&confirm('Reset Basic %, divisor and Night Bill to designation defaults?'))protectSetting('Reset calculation defaults',s=>Object.assign(s.cfg,def),render,render)}
function saveTime(k,e){if(!validTime(e.value)){e.value=S.cfg[k];toast('Choose a valid time.');return}const v=e.value,old=S.cfg[k];if(v!==old)protectSetting('Change ON duty schedule',s=>s.cfg[k]=v,refreshRate,()=>e.value=old)}
function saveNightPay(e){const v=e.value,old=S.cfg.nightPay;if(['current','next'].includes(v)&&v!==old)protectSetting('Change night bill payment timing',s=>s.cfg.nightPay=v,refreshRate,()=>e.value=old)}
function saveInterval(k,e){if(!numeric(e.value,0,1440)){toast('Enter 0–1440 minutes.');e.value=S.cfg.intervals[k];return}const v=+e.value,old=S.cfg.intervals[k];if(v!==old)protectSetting('Change ON interval',s=>s.cfg.intervals[k]=v,refreshRate,()=>e.value=old)}
function set(){
 const c=S.cfg,setup=!ready(),desc=setup?'Select your designation to enable your tracker.':'Designation automatically sets the applicable salary rules.';
 return (startupError?'<section class="card gold"><b>Data recovery required</b><p>'+esc(startupError)+'</p></section>':'')+
 '<section class="card blue"><div class="row"><b>'+(setup?'Welcome · Profile setup':'Personal profile')+'</b><span class="mu sm">V2.4.2</span></div><p class="mu sm">'+desc+'</p><label for="sn">Full name</label><input id="sn" placeholder="Enter your name" maxlength="80" value="'+esc(c.name)+'" onchange="saveName(this)"><label for="designation">Designation</label><select id="designation" onchange="chooseDesignation(this)"><option value="" '+(!ready()?'selected':'')+' disabled>Select your designation</option>'+DESIGNATIONS.map(d=>'<option '+(d===c.designation?'selected':'')+'>'+esc(d)+'</option>').join('')+'</select><label for="gross">Gross salary · '+YR+' (৳)</label><input id="gross" type="number" step="0.01" inputmode="decimal" min="0" value="'+(gr()||'')+'" placeholder="Enter gross salary" onchange="saveGross(this)"><p class="mu sm">Gross salary applies from '+YR+' onward until a later year is configured.</p><button class="btn" onclick="go(\'home\')" '+(!ready()||locked?'disabled':'')+'> '+(setup?'Continue':'Open dashboard')+'</button></section>'+
 '<section class="card teal"><b>Salary calculation parameters</b><div class="grid">'+numberField('bp','Basic % of gross',0,100)+numberField('dv','OT divisor (hours)',0.01)+'</div><div class="grid">'+numberField('conv','Conveyance deduction (৳)')+numberField('pf','PF % of basic',0,100)+'</div>'+numberField('prev','Dec 2025 OT paid in Jan 2026 (৳)')+
 '<div class="fl"><span>Calculated basic salary</span><b id="basicLabel">'+cash(basic())+'</b></div><div class="fl"><span>OT rate / hour (rounded to 2 decimals)</span><b id="rateLabel" class="pos">'+cash(rate())+'</b></div><button class="btn g" style="margin-top:8px" onclick="resetDefaults()" '+(!ready()?'disabled':'')+'>Reset designation defaults</button><p class="mu sm">Changes apply to all reports, including existing records. Gross salary is stored by year.</p></section>'+
 '<section class="card violet"><b>Over Night (ON) rules</b><div class="grid"><div><label for="onStart">Start · first day</label><input id="onStart" type="time" value="'+c.onStart+'" onchange="saveTime(\'onStart\',this)"></div><div><label for="onEnd">End · next day</label><input id="onEnd" type="time" value="'+c.onEnd+'" onchange="saveTime(\'onEnd\',this)"></div></div>'+
 '<div class="grid">'+numberField('duty','Current general-day duty (h)',0,24)+numberField('nextDuty','Next general-day duty (h)',0,24)+'</div>'+
 '<div class="grid">'+INTERVALS.map(([k,l])=>'<div><label for="i_'+k+'">'+l+' (min)</label><input type="number" id="i_'+k+'" inputmode="numeric" min="0" max="1440" step="1" value="'+c.intervals[k]+'" onchange="saveInterval(\''+k+'\',this)"></div>').join('')+'</div>'+line('Total ON duration','<span id="onDurationLabel">'+fmt(onCalc('s','s').duration/60)+' hours</span>')+line('Total interval','<span id="onIntervalLabel">'+fmt(onBreak()/60)+' hours</span>')+numberField('nightBill','Additional night bill per ON duty (৳)')+'<label for="nightPay">Night bill paid in salary</label><select id="nightPay" onchange="saveNightPay(this)"><option value="next" '+(c.nightPay==='next'?'selected':'')+'>Following month</option><option value="current" '+(c.nightPay==='current'?'selected':'')+'>Same month</option></select><p class="mu sm">Friday and Saturday default to Holiday; change either date when entering ON duty. Existing ON records follow these settings.</p></section>'+
 appLockSettings()+
 '<section class="card"><b>Backup & restore</b><p class="mu sm">Works with the previous version’s JSON text and new backup files. Restore replaces existing records.</p><label for="bk">Backup JSON</label><textarea id="bk" rows="4" placeholder="Paste your previous backup here"></textarea><div class="grid" style="margin-top:8px"><button class="btn g" onclick="bk()">Show / Copy</button><button class="btn" onclick="rs()">Preview restore</button><button class="btn g" onclick="downloadBackup()">Export JSON</button><button class="btn g" onclick="$(\'importFile\').click()">Import file</button></div><input id="importFile" type="file" accept=".json,.txt,application/json,text/plain" hidden onchange="importFile(this)"><div class="grid" style="margin-top:8px"><button class="btn g" onclick="restoreSafety()">Restore safety backup</button><button class="btn d" onclick="eraseAll()">Erase all data</button></div>'+(hasArchives()?'<button class="btn g archive-choice" onclick="recoverPrevious()">Recover previous installation</button>':'')+'</section>'
}
function backupText(){if(appLocked)return '';if(locked)return localStorage.getItem(K)||JSON.stringify(S);return JSON.stringify(S)}
function bk(){withUnlocked(copyBackup)}
async function copyBackup(){if(appLocked)return;const t=$('bk');if(!t)return;t.value=backupText();t.focus();t.select();try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(t.value);toast('Backup copied');return}}catch(e){}if(appLocked)return;try{if(document.execCommand('copy'))toast('Backup copied');else toast('Select and copy the backup text.')}catch(e){toast('Select and copy the backup text.')}}
function downloadBackup(){withUnlocked(exportBackup)}
async function exportBackup(){
 if(appLocked)return;
 const data=backupText(),name='OT-Tracker-Backup-'+todayS()+'.json';
 try{const cap=window.Capacitor;if(cap?.isNativePlatform?.()&&cap.Plugins?.Filesystem&&cap.Plugins?.Share){const f=await cap.Plugins.Filesystem.writeFile({path:name,data,directory:'CACHE',encoding:'utf8'});if(appLocked)return;await cap.Plugins.Share.share({title:'OT Tracker Backup',files:[f.uri],dialogTitle:'Save or share backup'});return}}catch(e){toast('File sharing unavailable. Use Show / Copy.');return}
 if(appLocked)return;const url=URL.createObjectURL(new Blob([data],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
async function importFile(input){const file=input.files?.[0];if(!file)return;if(file.size>20*1024*1024){toast('Backup is too large.');input.value='';return}try{const text=await file.text();if(appLocked){pendingImportText=text;return}const field=$('bk');if(!field)return;field.value=text;rs()}catch(e){toast('Could not read file.')}input.value=''}
function rs(){if(appLocked)return;const raw=$('bk').value;withUnlocked(()=>{try{const d=migrate(JSON.parse(raw));previewRestore(d)}catch(e){toast('Invalid backup: '+e.message)}})}
let pendingRestore=null;
function previewRestore(d){if(appLocked)return;pendingRestore=d;
 $('sh').innerHTML='<div class="row"><b>Restore preview</b><button class="close" onclick="cl()" aria-label="Close">✕</button></div><p class="mu">This will replace your current data. A safety copy of the current data will be saved first.</p>'+line('Name',esc(d.cfg.name||'Not set'))+line('Designation',esc(d.cfg.designation||'Select after restore'))+line('Daily OT records',Object.keys(d.rec).length)+line('Over Night records',Object.values(d.rec).filter(isON).length)+line('Monthly salary entries',Object.keys(d.mon).length)+line('Salary years',Object.keys(d.gy).length)+'<button class="btn" style="margin-top:12px" onclick="applyRestore()">Confirm restore</button><button class="btn g" style="margin-top:8px" onclick="cl()">Cancel</button>';
 $('mod').classList.add('show')
}
function applyRestore(){if(appLocked||!pendingRestore)return;
 try{const old=localStorage.getItem(K)||JSON.stringify(S);localStorage.setItem(SAFETY,old);localStorage.setItem(K,JSON.stringify(pendingRestore));S=pendingRestore;locked=false;startupError='';pendingRestore=null;markReleaseSeen();cl();go('set');toast('Backup restored successfully.')}catch(e){toast('Restore failed; original data retained.')}
}
function restoreSafety(){withUnlocked(()=>{try{const d=localStorage.getItem(SAFETY);if(!d)return toast('No safety backup found.');previewRestore(migrate(JSON.parse(d)))}catch(e){toast('Safety backup cannot be restored.')}})}
function eraseAll(){if(appLocked||!confirm('Erase ALL records, salary entries and settings? A safety copy will be kept.'))return;withUnlocked(()=>{try{localStorage.setItem(SAFETY,localStorage.getItem(K)||JSON.stringify(S));localStorage.setItem(K,JSON.stringify(SEED));S=clone(SEED);locked=false;startupError='';go('set');toast('Data reset.')}catch(e){toast('Reset failed. Data was not erased.')}})}
const RL={g:{p:[['16:00','20:00',.5],['16:00','21:30',.5],['16:00','23:15',1]]},s:{p:[['07:00','16:00',1],['07:00','20:00',1.5],['07:00','21:30',2],['07:00','23:15',2]]},f:{p:[['07:00','17:00',1.5],['07:00','20:00',2],['07:00','21:30',2.5]]}};
const tsel=(id,v)=>{const [h,m]=v.split(':');return '<div class="tp"><select id="'+id+'h" aria-label="Hour" onchange="pv()">'+Array.from({length:24},(_,i)=>'<option '+(pad(i)===h?'selected':'')+'>'+pad(i)+'</option>').join('')+'</select><b>:</b><select id="'+id+'m" aria-label="Minute" onchange="pv()">'+Array.from({length:60},(_,i)=>'<option '+(pad(i)===m?'selected':'')+'>'+pad(i)+'</option>').join('')+'</select></div>'};
const gT=id=>$(id+'h').value+':'+$(id+'m').value;
const sT=(id,v)=>{$(id+'h').value=v.slice(0,2);$(id+'m').value=v.slice(3)};
function dayButtons(t,fn,d){return '<div class="ch"><button class="'+(t==='g'?'on':'')+'" onclick="'+fn+'(\'g\')">General day</button><button class="'+(t!=='g'?'on':'')+'" onclick="'+fn+'(\''+(wd(d)===5?'f':'s')+'\')">Holiday</button></div>'+(t!=='g'?'<div class="ch"><button class="'+(t==='f'?'on':'')+'" onclick="'+fn+'(\'f\')">Friday</button><button class="'+(t==='s'?'on':'')+'" onclick="'+fn+'(\'s\')">Saturday / Govt. Holiday</button></div>':'')}
function openE(d){
 if(appLocked)return;
 if(!ready()){go('set');return}const pre=typeof d==='string'?d:null,today=todayS(),dd=pre||(today.startsWith(mk(M))?today:mk(M)+'-01');ed=S.rec[dd]&&pre?dd:null;
 const r=ed?S.rec[ed]:null;MODE=isON(r)?'on':'regular';DT=r?nt(r[3],dd):defT(dd);NT=r&&isON(r)?nt(r[5],nextDate(dd)):defT(nextDate(dd));
 $('sh').innerHTML='<div class="row"><b style="font-size:18px">'+(ed?'Edit':'Add')+' overtime</b><button class="close" onclick="cl()" aria-label="Close">✕</button></div><label for="fd">Duty start date</label><input type="date" id="fd" value="'+dd+'" oninput="changeDate()"><label>Duty type</label><div class="ch" id="modeButtons"></div><label>Current day type</label><div id="dtb"></div><div id="regularForm"><div class="ch" id="pc"></div><div class="grid"><div><label>Start (24 h)</label>'+tsel('fs',r?r[0]:'16:00')+'</div><div><label>End (24 h)</label>'+tsel('fe',r?r[1]:'20:00')+'</div></div><label for="fi">Break / interval (hours)</label><input type="number" min="0" max="24" step="0.25" inputmode="decimal" id="fi" value="'+(r?r[2]:.5)+'" oninput="pv()"><div class="ch" id="bc">'+[0,.25,.5,1,1.5,2,2.5].map(x=>'<button onclick="$(\'fi\').value='+x+';pv()">'+x+'</button>').join('')+'</div></div><div id="onForm" hidden><label>Next day · <span id="nextDateLabel"></span></label><div id="ntb"></div><div class="card blue" style="margin:8px 0 0" id="onDetails"></div></div><div class="pv"><div class="sm">Earned overtime</div><b id="po"></b><div id="nightPreview"></div></div><button class="btn" onclick="sd()">Save record</button>'+(ed?'<button class="btn d" style="margin-top:8px" onclick="dl()">Delete record</button>':'');
 $('mod').classList.add('show');refreshEntry(!ed)
}
function changeDate(){const d=$('fd').value;if(!validDate(d))return;DT=defT(d);NT=defT(nextDate(d));refreshEntry(MODE==='regular')}
function setMode(m){MODE=m;refreshEntry(false)}
function setT(t){DT=t;refreshEntry(MODE==='regular')}
function setNT(t){NT=t;refreshEntry(false)}
function refreshEntry(preset){
 const d=$('fd').value;if(!validDate(d))return;
 $('modeButtons').innerHTML='<button class="'+(MODE==='regular'?'on':'')+'" onclick="setMode(\'regular\')">Regular OT</button><button class="'+(MODE==='on'?'on':'')+'" onclick="setMode(\'on\')">Over Night (ON)</button>';
 $('dtb').innerHTML=dayButtons(DT,'setT',d);$('regularForm').hidden=MODE==='on';$('onForm').hidden=MODE!=='on';
 $('nextDateLabel').textContent=nextDate(d);$('ntb').innerHTML=dayButtons(NT,'setNT',nextDate(d));
 CUR=RL[DT].p;$('pc').innerHTML=CUR.map((p,i)=>'<button onclick="pr('+i+')">'+p[0]+'–'+p[1]+' · '+fmt(hrs(...p))+'h</button>').join('');
 if(preset&&MODE==='regular')pr(0);else pv()
}
function pr(i){const p=CUR[i];sT('fs',p[0]);sT('fe',p[1]);$('fi').value=p[2];pv()}
function pv(){
 const d=$('fd').value,y=validDate(d)?+d.slice(0,4):YR;let h=0;
 if(MODE==='on'){const a=onCalc(DT,NT);h=a.hours;
 $('onDetails').innerHTML=line('Duty schedule',S.cfg.onStart+' → '+S.cfg.onEnd+' (+1 day)')+line('Total duration',fmt(a.duration/60)+' h')+line('Total interval',fmt(a.interval/60)+' h')+line('Regular duty deduction',fmt(a.ded/60)+' h');
 $('nightPreview').innerHTML=line('Night bill',cash(S.cfg.nightBill))+line('Total earnings',cash(money(h*rate(y))+S.cfg.nightBill),'pos');
 }else{h=hrs(gT('fs'),gT('fe'),$('fi').value);$('nightPreview').innerHTML='';document.querySelectorAll('#pc button').forEach((b,i)=>{const p=CUR[i];b.classList.toggle('on',p[0]===gT('fs')&&p[1]===gT('fe')&&+p[2]===+$('fi').value)});document.querySelectorAll('#bc button').forEach(b=>b.classList.toggle('on',+b.textContent===+$('fi').value))}
 $('po').textContent=fmt(h)+' h · '+cash(money(h*rate(y)))
}
function sd(){
 if(appLocked)return;
 const d=$('fd').value;if(!validDate(d))return toast('Select a valid date.');
 if(!ready())return toast('Select a designation first.');
 let r;
 if(MODE==='on'){const a=onCalc(DT,NT);if(a.interval>a.duration)return toast('ON interval exceeds the duty duration.');r=[S.cfg.onStart,S.cfg.onEnd,a.interval/60,DT,'on',NT]}
 else{const s=gT('fs'),e=gT('fe'),i=$('fi').value;if(!numeric(i,0,24)||+i>hrs(s,e,0))return toast('Break must be within the duty duration.');r=[s,e,+i,DT]}
 if(S.rec[d]&&d!==ed&&!confirm('Replace the existing record for '+d+'?'))return;
 const original=ed,apply=()=>{if(update(s=>{if(original&&original!==d)delete s.rec[original];s.rec[d]=r})){YR=+d.slice(0,4);M=+d.slice(5,7);cl();go('rec');toast('Record saved.')}};
 if(original||S.rec[d])withUnlocked(apply);else apply()
}
function dl(){if(appLocked)return;const d=ed;if(d&&confirm('Delete this record?'))withUnlocked(()=>{if(update(s=>delete s.rec[d])){cl();render();toast('Record deleted.')}})}
function cl(){$('mod').classList.remove('show');pendingRestore=null}
installAppLockLifecycle();
go(ready()?'home':'set');
if(startupError&&!appLocked)toast(startupError);
