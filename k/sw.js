// Serves the files of this folder, which are stored encrypted, to a browser that holds the key.
const ROOT=new URL('./',self.location).pathname,STORE='k1';
addEventListener('install',()=>skipWaiting());
addEventListener('activate',e=>e.waitUntil(clients.claim()));
const idb=()=>new Promise((ok,no)=>{const r=indexedDB.open('k',1);r.onupgradeneeded=()=>{r.result.createObjectStore('key');r.result.createObjectStore('data')};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
// "b" holds the key as bytes, because Safari can store a key object and then not read it back; "k" is the earlier form
async function held(){const db=await idb();try{const get=n=>new Promise((ok,no)=>{const q=db.transaction('key').objectStore('key').get(n);q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)}),v=await get('b')||await get('k').catch(()=>null);if(!v)return null;if(v.until<Date.now()){await forget(db);return null}
  return{base:v.base,key:v.raw?await crypto.subtle.importKey('raw',v.raw,'AES-GCM',false,['encrypt','decrypt']):v.key}}finally{db.close()}}
const forget=db=>new Promise((ok,no)=>{const t=db.transaction('key','readwrite'),s=t.objectStore('key');s.delete('b');s.delete('k');t.oncomplete=ok;t.onerror=()=>no(t.error)});
async function open(k,name,buf){ // 12 bytes of IV, then the sealed data: one byte (1 = gzip) and the content
  const u=new Uint8Array(buf),p=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:u.subarray(0,12),additionalData:new TextEncoder().encode(name)},k.key,u.subarray(12)));
  const body=new Blob([p.subarray(1)]);return p[0]?new Response(body.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():body.arrayBuffer()}
let list,listAt=0;
async function index(k){
  if(list&&Date.now()-listAt<60000)return list;
  const c=await caches.open(STORE),url=k.base+'index';let r;
  try{r=await fetch(url,{cache:'no-cache'});if(!r.ok)throw 0;await c.put(url,r.clone())}catch{r=await c.match(url);if(!r)throw Error('offline')}
  const l=JSON.parse(new TextDecoder().decode(await open(k,'index',await r.arrayBuffer())));
  list=l;listAt=Date.now();
  const keep=new Set(Object.values(l).flatMap(f=>f.p).map(n=>k.base+n).concat(url));
  for(const q of await c.keys())if(!keep.has(q.url))c.delete(q);
  return l}
async function piece(k,n){const c=await caches.open(STORE),url=k.base+n;let r=await c.match(url);
  if(!r){r=await fetch(url);if(!r.ok)throw Error('offline');try{await c.put(url,r.clone())}catch{}}
  return open(k,n,await r.arrayBuffer())}
const page=(code,t)=>new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${t}</title><body style="font:20px Georgia,serif;margin:15vh auto;max-width:30em;padding:0 20px;background:#FBF8F1"><p>${t}</p><p><a href="/" style="color:#A51C1C">Home</a></p>`,{status:code,headers:{'Content-Type':'text/html; charset=utf-8'}});
async function answer(req,path){
  const k=await held();
  if(!k){list=null;caches.delete(STORE);return req.mode==='navigate'?fetch(req).catch(()=>page(503,'It could not be opened. Check the connection and try again.')):new Response('',{status:401})}
  let l;try{l=await index(k)}catch(e){return page(503,'It could not be opened. Check the connection and try again.')}
  if(!l[path]&&l[path+'/index.html'])return Response.redirect(ROOT+path+'/',302);
  const f=l[path]||l[path+'index.html'];if(!f)return page(404,'That page was not found.');
  const head={'Content-Type':f.t,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes'};
  try{
    const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.get('Range')||'');
    if(m&&(m[1]||m[2])){const a=m[1]?+m[1]:Math.max(0,f.s-m[2]),b=Math.min(m[1]&&m[2]?+m[2]:f.s-1,f.s-1);
      if(a>b)return new Response('',{status:416,headers:{'Content-Range':`bytes */${f.s}`}});
      const i=Math.floor(a/f.z),j=Math.floor(b/f.z),part=await Promise.all(f.p.slice(i,j+1).map(n=>piece(k,n)));
      return new Response(new Blob(part).slice(a-i*f.z,b-i*f.z+1),{status:206,headers:{...head,'Content-Range':`bytes ${a}-${b}/${f.s}`}})}
    return new Response(new Blob(await Promise.all(f.p.map(n=>piece(k,n)))),{headers:head});
  }catch(e){return page(503,'It could not be opened. Check the connection and try again.')}
}
addEventListener('fetch',e=>{const u=new URL(e.request.url);if(u.origin!==location.origin||!u.pathname.startsWith(ROOT)||e.request.method!=='GET')return;
  const p=u.pathname.slice(ROOT.length);if(p==='sw.js'||p==='k.json')return;
  let path;try{path=decodeURIComponent(p)}catch{return}e.respondWith(answer(e.request,path))});
