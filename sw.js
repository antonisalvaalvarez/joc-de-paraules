// Primer la xarxa (per rebre canvis); si no n'hi ha, la còpia desada.
const C='joc-v1',F=['./','manifest.webmanifest','icona-192.png','icona-512.png'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(F)))});
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const h=new URL(e.request.url).hostname;
  if(e.request.method!=='GET'||!(h===location.hostname||h.startsWith('fonts.')))return;
  e.respondWith(fetch(e.request).then(r=>{const k=r.clone();if(r.ok||r.type==='opaque')e.waitUntil(caches.open(C).then(c=>c.put(e.request,k)));return r}).catch(()=>caches.match(e.request,{ignoreSearch:h===location.hostname})));
});
