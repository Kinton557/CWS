const V='cws-v3',SHELL=['app.html','offline.html','style.css','assets/api-base.js','assets/theme-init.js','assets/firebase-config.js','assets/firebase-auth.js','assets/pwa.js','favicon.svg','icon-192.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const q=e.request,u=new URL(q.url);
 if(q.method!=='GET'||u.origin!==location.origin)return;
 if(q.mode==='navigate'){e.respondWith(fetch(q).then(x=>{const c=x.clone();caches.open(V).then(h=>h.put(q,c));return x}).catch(()=>caches.match(q,{ignoreSearch:true}).then(m=>m||caches.match('offline.html'))));return}
 e.respondWith(caches.match(q).then(m=>{const f=fetch(q).then(x=>{if(x.ok){const c=x.clone();caches.open(V).then(h=>h.put(q,c))}return x}).catch(()=>m);return m||f}))});
