const C = 'vault-v3';
const mf = n => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(c => c.addAll(['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'])));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(k => Promise.all(k.filter(x => x !== C && x !== 'vault-data').map(x => caches.delete(x))))
      .then(() => clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || /google|gstatic/.test(u.host)) return;
  e.respondWith(
    fetch(e.request).then(r => {
      if (r.ok || r.type === 'opaque') {
        const c = r.clone();
        caches.open(C).then(x => x.put(e.request, c));
      }
      return r;
    }).catch(() => caches.match(e.request))
  );
});

async function summary() {
  const c = await caches.open('vault-data'), r = await c.match('d');
  if (!r) return '';
  const rows = await r.json(), n = new Date(), p = x => String(x).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  const ws = new Date(n);
  ws.setDate(n.getDate() - ((n.getDay() + 6) % 7));
  const t = iso(n), w = iso(ws), S = f => mf(rows.filter(f).reduce((s, x) => s + x[1], 0));
  return `This week: ${S(x => x[0] >= w && x[0] <= t)}\nThis month: ${S(x => x[0].slice(0, 7) == t.slice(0, 7))}\nThis year: ${S(x => x[0].slice(0, 4) == t.slice(0, 4))}`;
}

async function show() {
  const b = await summary();
  if (b) await self.registration.showNotification('Your spending so far', { body: b, icon: 'icon-192.png', tag: 'vault-summary' });
}

self.addEventListener('message', e => { if (e.data === 'summary') e.waitUntil(show()); });
self.addEventListener('periodicsync', e => { if (e.tag === 'vault-summary') e.waitUntil(show()); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window' }).then(l => l.length ? l[0].focus() : clients.openWindow('./')));
});
