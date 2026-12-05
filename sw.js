const C = 'vault-v27';
const mf = (n, cur) => (cur === 'USD' ? '$' : 'C$') + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const CDN = /(^|\.)(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net)$/;
const LIBS = [
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.5.31/jspdf.plugin.autotable.min.js',
  'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(async c => {
    await c.addAll(['./', './index.html', './manifest.json']);
    await Promise.allSettled([
      ...['./icon-192.png', './icon-512.png'].map(u => c.add(u)),
      ...LIBS.map(u => fetch(u, { mode: 'no-cors' }).then(r => c.put(u, r)))
    ]);
  }));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(x => x !== C && x !== 'vault-data').map(x => caches.delete(x)));
    await clients.claim();
    (await clients.matchAll({ type: 'window' })).forEach(w => w.postMessage('updated'));
  })());
});

/* Opens instantly from cache, refreshes in the background (stale-while-revalidate) */
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  const same = u.origin === self.location.origin;
  if (!same && !CDN.test(u.hostname)) return;
  e.respondWith((async () => {
    const c = await caches.open(C);
    const hit = await c.match(e.request, { ignoreSearch: same && e.request.mode === 'navigate' });
    const net = fetch(e.request).then(r => {
      if (r && (r.ok || r.type === 'opaque')) c.put(e.request, r.clone());
      return r;
    }).catch(() => null);
    e.waitUntil(net);
    return hit || (await net) || (same ? await c.match('./index.html') : Response.error());
  })());
});

async function summary() {
  const c = await caches.open('vault-data'), r = await c.match('d');
  if (!r) return '';
  const payload = await r.json();
  const rows = Array.isArray(payload) ? payload : (payload.rows || []);
  const cur = Array.isArray(payload) ? 'NIO' : (payload.cur || 'NIO');
  const rate = Number(payload.rate || 36.68);
  const sell = Number(payload.rateSell || rate);
  const conv = x => {
    const amt = Number(x[1] || 0);
    const rc = x[2] || 'NIO';
    if (rc === cur) return amt;
    return rc === 'USD' ? amt * rate : amt / sell;
  };
  const n = new Date(), p = x => String(x).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  const ws = new Date(n);
  ws.setDate(n.getDate() - ((n.getDay() + 6) % 7));
  const t = iso(n), w = iso(ws), S = f => mf(rows.filter(f).reduce((s, x) => s + conv(x), 0), cur);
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
