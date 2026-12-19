const V='cws-v4',SHELL=['app.html','offline.html','index.html','style.css','script.js','assets/motion.css','assets/api-base.js','assets/theme-init.js','assets/firebase-config.js','assets/firebase-auth.js','assets/pwa.js','favicon.svg','icon-192.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>Promise.all(SHELL.map(u=>c.add(u).catch(()=>{})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
// Pages: try the network, but on a slow mobile connection fall back to the saved copy after 4 seconds
// instead of showing a blank screen. The network copy still refreshes the cache in the background.
function pageFromNetworkOrCache(q){
 const net=fetch(q).then(x=>{if(x.ok){const c=x.clone();caches.open(V).then(h=>h.put(q,c))}return x});
 const cached=()=>caches.match(q,{ignoreSearch:true});
 const timeout=new Promise(res=>setTimeout(()=>res(null),4000));
 return Promise.race([net.catch(()=>null),timeout]).then(r=>r||cached().then(m=>m||net.catch(()=>caches.match('offline.html'))));
}
self.addEventListener('fetch',e=>{const q=e.request,u=new URL(q.url);
 if(q.method!=='GET'||u.origin!==location.origin)return;
 if(q.mode==='navigate'){e.respondWith(pageFromNetworkOrCache(q));return}
 e.respondWith(caches.match(q).then(m=>{const f=fetch(q).then(x=>{if(x.ok){const c=x.clone();caches.open(V).then(h=>h.put(q,c))}return x}).catch(()=>m);return m||f}))});
