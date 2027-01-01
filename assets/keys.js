(()=>{
const SEQ='uuddlrlrba',ARROW={ArrowUp:'u',ArrowDown:'d',ArrowLeft:'l',ArrowRight:'r'};
let got='';
// a page of the folder /k/ that could not be opened (404.html) asks at once, then loads again
const inside=location.pathname.startsWith('/k/'),again=()=>{const t=+sessionStorage.k||0;if(Date.now()-t<15000)return false;sessionStorage.k=Date.now();location.reload();return true};
const step=c=>{got=(got+c).slice(-SEQ.length);if(got===SEQ){got='';ask()}};
addEventListener('keydown',e=>{if(e.metaKey||e.ctrlKey||e.altKey||e.target.closest?.('input,textarea,select,dialog'))return;const c=ARROW[e.key]||(e.key.length===1?e.key.toLowerCase():'');if(!c)return;if((got+c).endsWith(SEQ))e.preventDefault(); // or the last letter is typed into the password box
  step(c)});
// touch: swipes for the arrows, then two taps. Numbers are copied at once, because iPhones reuse the touch object.
// The steps so far are kept for a moment, since a swipe down at the top of the page can reload it.
let t0=null;
try{const[v,t]=JSON.parse(sessionStorage.kt||'[]');if(Date.now()-t<15000)got=v}catch{}
const touch=c=>{step(c);try{sessionStorage.kt=JSON.stringify([got,Date.now()])}catch{}};
addEventListener('touchstart',e=>{const t=e.touches[0];t0=e.touches.length===1&&!e.target.closest?.('dialog')?{x:t.clientX,y:t.clientY,a:t.clientX,b:t.clientY}:null},{passive:true});
addEventListener('touchmove',e=>{if(t0){t0.a=e.touches[0].clientX;t0.b=e.touches[0].clientY}},{passive:true});
const end=e=>{if(!t0)return;const t=e.type==='touchend'?e.changedTouches[0]:null,x=(t?t.clientX:t0.a)-t0.x,y=(t?t.clientY:t0.b)-t0.y,far=Math.max(Math.abs(x),Math.abs(y));t0=null;
  if(far>24)touch(Math.abs(x)>Math.abs(y)?x<0?'l':'r':y<0?'u':'d');
  else if(t&&far<12){const c=got.endsWith('uuddlrlrb')?'a':got.endsWith('uuddlrlr')?'b':'';if(c){if(e.cancelable)e.preventDefault();touch(c)}}};
addEventListener('touchend',end,{passive:false});addEventListener('touchcancel',end,{passive:true});
// or five quick taps on the name at the foot of the page: buttons for the same keys
let taps=[];
document.querySelector('footer span')?.addEventListener('click',()=>{taps=taps.filter(t=>Date.now()-t<3000).concat(Date.now());if(taps.length>=5){taps=[];pad()}});
function pad(){
  const d=document.createElement('dialog');d.setAttribute('aria-label','Keys');
  d.innerHTML='<div style="display:grid;grid-template-columns:repeat(3,64px);gap:8px;justify-content:center;touch-action:manipulation">'+[['u','↑',2,1,'Up'],['l','←',1,2,'Left'],['r','→',3,2,'Right'],['d','↓',2,3,'Down'],['b','B',1,4,'B'],['a','A',3,4,'A'],['','×',2,4,'Close']].map(([c,t,x,y,n])=>`<button type="button" data-c="${c}" aria-label="${n}" style="grid-area:${y}/${x};height:64px;font:600 26px Georgia,serif;border-radius:12px;border:1.5px solid #A51C1C;background:#FFFDF8;color:#A51C1C;touch-action:manipulation">${t}</button>`).join('')+'</div>';
  d.style.cssText='border:1px solid #cfc6b2;border-radius:16px;padding:20px;background:#FBF8F1';
  got='';d.onclick=e=>{const b=e.target.closest('button');if(!b)return;const c=b.dataset.c;if(!c)return d.close();if((got+c).endsWith(SEQ))d.close();step(c)};
  d.onclose=()=>d.remove();document.body.append(d);d.showModal();
}

const idb=()=>new Promise((ok,no)=>{const r=indexedDB.open('k',1);r.onupgradeneeded=()=>{r.result.createObjectStore('key');r.result.createObjectStore('data')};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
// "b" holds the key as bytes, because Safari can store a key object and then not read it back; "k" is the earlier form
async function held(){const db=await idb();try{const get=n=>new Promise((ok,no)=>{const q=db.transaction('key').objectStore('key').get(n);q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)}),v=await get('b')||await get('k').catch(()=>null);if(!v)return null;if(v.until<Date.now()){await forget(db);return null}
  return{base:v.base,key:v.raw?await crypto.subtle.importKey('raw',v.raw,'AES-GCM',false,['encrypt','decrypt']):v.key}}finally{db.close()}}
const forget=db=>new Promise((ok,no)=>{const t=db.transaction('key','readwrite'),s=t.objectStore('key');s.delete('b');s.delete('k');t.oncomplete=ok;t.onerror=()=>no(t.error)});
async function open(pw,keep){
  const r=await fetch('/k/k.json',{cache:'no-cache'});if(!r.ok)throw Error('load');
  const j=await r.json();
  const from=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw.normalize('NFKC').trim()),'PBKDF2',false,['deriveKey']);
  const wrap=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:bytes(j.salt),iterations:j.n},from,{name:'AES-GCM',length:256},false,['decrypt']);
  let raw;try{raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(j.iv)},wrap,bytes(j.key))}catch{throw Error('wrong')}
  raw=new Uint8Array(raw);const key=await crypto.subtle.importKey('raw',raw.slice(0,32),'AES-GCM',false,['encrypt','decrypt']),base=new TextDecoder().decode(raw.slice(32));
  const db=await idb(),until=Date.now()+(keep?60*864e5:12*36e5),put=(v,n)=>new Promise((ok,no)=>{const t=db.transaction('key','readwrite');t.objectStore('key').put(v,n);t.oncomplete=ok;t.onerror=t.onabort=()=>no(t.error)});
  await put({raw:raw.slice(0,32),base,until},'b');await put({key,base,until},'k').catch(()=>{});db.close();
  await ready();if(inside){const t=sessionStorage.k2||0;if(Date.now()-t<60000)throw Error('old');sessionStorage.k2=Date.now();sessionStorage.removeItem('k');again();return}await show({key,base});document.getElementById(shown)?.scrollIntoView({behavior:'smooth'});
}
async function ready(){
  const reg=await navigator.serviceWorker.register('/k/sw.js',{scope:'/k/',updateViaCache:'none'});
  await reg.update().catch(()=>{}); // take a newer worker at once
  const w=reg.installing||reg.waiting||reg.active;
  if(w.state!=='activated')await new Promise(ok=>w.addEventListener('statechange',()=>w.state==='activated'&&ok()));
}
// once open, the home page gets one more section, which is stored sealed like the rest
let shown;
async function show(v){
  const r=await fetch(v.base+'home',{cache:'no-cache'});if(!r.ok)throw Error('load');
  const u=new Uint8Array(await r.arrayBuffer()),p=await crypto.subtle.decrypt({name:'AES-GCM',iv:u.subarray(0,12),additionalData:new TextEncoder().encode('home')},v.key,u.subarray(12));
  const t=document.createElement('template');t.innerHTML=new TextDecoder().decode(new Uint8Array(p).subarray(1));
  const sec=t.content.querySelector('section'),link=t.content.querySelector('nav a');shown=sec.id;if(document.getElementById(shown))return;
  sec.querySelector('button').onclick=async()=>{const db=await idb();await forget(db);db.close();await caches.delete('k1');sec.remove();link.remove();scrollTo({top:0})};
  const at=document.getElementById('sacraments');at?at.before(sec):document.body.append(sec);document.querySelector('nav')?.prepend(link);
}
// a link ending in #u=… fills the box by itself; that part of an address is never sent to the server, and it is taken out at once
let given=/^#u=(.+)/.exec(location.hash)?.[1];
if(given){try{given=decodeURIComponent(given)}catch{}history.replaceState(null,'',location.pathname+location.search)}
addEventListener('hashchange',()=>{if(location.hash.startsWith('#u='))location.reload()});
const back=(async()=>{if(given)return;if(!navigator.serviceWorker||!(await navigator.serviceWorker.getRegistration('/k/'))&&!(await indexedDB.databases?.())?.some(d=>d.name==='k'))return;
  const v=await held();if(!v)return;if(inside){await ready();return again()}await show(v);if(location.hash==='#'+shown)document.getElementById(shown).scrollIntoView();await ready()})().catch(()=>{});
if(given)setTimeout(ask,0,given);else if(inside)back.then(x=>x||ask());
let d;
function ask(fill){
  if(!d){
    d=document.createElement('dialog');d.setAttribute('aria-labelledby','kt');
    d.innerHTML=`<form><h2 id="kt">Password</h2><p role="alert"></p><input type="password" autocomplete="current-password" aria-label="Password" required><label><input type="checkbox"> Keep this device unlocked for 60 days</label><div><button type="button">Cancel</button><button>Open</button></div><p style="margin:16px 0 0;text-align:right"><a href="#" role="button" style="color:#A51C1C;font-size:17px">Copy a link that fills this in</a></p></form>`;
    const s=document.createElement('style');s.textContent=`dialog{width:min(380px,88vw);box-sizing:border-box;border:1px solid #cfc6b2;border-radius:10px;padding:26px;background:#FBF8F1;color:#111;font:19px/1.45 'EB Garamond',Garamond,Georgia,serif}dialog::backdrop{background:#1118}dialog h2{margin:0 0 10px;font-weight:500;font-size:32px}dialog p{margin:0 0 8px;color:#A51C1C}dialog p:empty{display:none}dialog input[type=password]{box-sizing:border-box;width:100%;font:inherit;padding:10px 12px;border:1px solid #8a8272;border-radius:6px;background:#fff}dialog label{display:flex;gap:10px;align-items:center;margin:14px 0 20px;font-size:17px}dialog label input{width:18px;height:18px;accent-color:#A51C1C}dialog form>div{display:flex;gap:10px;justify-content:flex-end}dialog button{font:inherit;padding:8px 24px;border-radius:999px;border:1.5px solid #A51C1C;background:none;color:#A51C1C;cursor:pointer}dialog button:last-child{background:#A51C1C;color:#fff}dialog button:disabled{opacity:.6}`;
    document.head.append(s);document.body.append(d);
    const f=d.firstChild,[pw,keep]=f.querySelectorAll('input'),msg=f.querySelector('p'),link=f.querySelector('a'),[no,go]=f.querySelectorAll('button');
    no.onclick=()=>d.close();d.onclose=()=>{pw.value='';msg.textContent='';link.textContent='Copy a link that fills this in'};
    link.onclick=async e=>{e.preventDefault();if(!pw.value){msg.textContent='Type the password first.';return pw.focus()}
      const u=location.origin+'/#u='+encodeURIComponent(pw.value.trim());try{await navigator.clipboard.writeText(u);link.textContent='Copied'}catch{prompt('Copy this link:',u)}};
    f.onsubmit=async e=>{e.preventDefault();go.disabled=true;go.textContent='Opening…';msg.textContent='';
      try{if(!navigator.serviceWorker||!crypto.subtle)throw Error('old');await open(pw.value,keep.checked);d.close()}
      catch(x){msg.textContent={wrong:'That password is not right.',old:'This browser can’t open it here. A private window may be the reason.'}[x.message]||'It could not be opened. Check the connection and try again.';pw.select()}
      go.disabled=false;go.textContent='Open'};
  }
  d.showModal();
  if(fill){const[pw,keep]=d.querySelectorAll('input');pw.value=fill;keep.checked=true;d.querySelector('form').requestSubmit()}
}
})();
