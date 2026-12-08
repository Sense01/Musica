const C='drums-v57';
// imagens de arranque do iPhone: cache própria que passa de versão em versão (só descarrega as que faltam). Mudar o nome se as imagens mudarem.
const SC='drums-startup-1',IMGS=["startup/startup-1320x2868.png", "startup/startup-1206x2622.png", "startup/startup-1260x2736.png", "startup/startup-1290x2796.png", "startup/startup-1179x2556.png", "startup/startup-1284x2778.png", "startup/startup-1170x2532.png", "startup/startup-1125x2436.png", "startup/startup-1242x2688.png", "startup/startup-828x1792.png", "startup/startup-750x1334.png"];
const FILES=['./','index.html','manifest.webmanifest','apple-touch-icon.png','icon-192.png','icon-512.png','favicon-32.png','favicon.ico'];
self.addEventListener('install',e=>{e.waitUntil(Promise.all([caches.open(C).then(c=>Promise.all(FILES.map(f=>c.add(f).catch(()=>{})))),
  caches.open(SC).then(c=>Promise.all(IMGS.map(f=>c.match(f).then(m=>m||c.add(f)).catch(()=>{}))))]).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!==SC).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  // cache:'no-cache' pergunta sempre ao servidor se há versão nova (o GitHub Pages deixa reutilizar 10 min)
  e.respondWith(fetch(r.url,{cache:'no-cache',credentials:'same-origin'}).then(res=>{if(res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}return res})
    .catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||(r.mode==='navigate'?caches.match('index.html'):Response.error()))));
});
