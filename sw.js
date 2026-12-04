const C = 'vault-v11';
const mf = (n, cur) => (cur === 'USD' ? '$' : 'C$') + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(C).then(async c => {
      const core = ['./', './index.html', './manifest.json'];
      await c.addAll(core);
      for (const icon of ['./icon-192.png', './icon-512.png']) {
        try {
          const res = await fetch(icon);
          if (res.ok) await c.put(icon, res);
        } catch (_) {}
      }
    })
  );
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
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;

  e.respondWith(
    fetch(e.request).then(r => {
      if (r.ok) {
        const clone = r.clone();
        caches.open(C).then(x => x.put(e.request, clone));
      }
      return r;
    }).catch(() => caches.match(e.request))
  );
});

async function summary() {
  const c = await caches.open('vault-data'), r = await c.match('d');
  if (!r) return '';
  const payload = await r.json();
  const rows = Array.isArray(payload) ? payload : (payload.rows || []);
  const cur = Array.isArray(payload) ? 'NIO' : (payload.cur || 'NIO');
  const rate = Number(payload.rate || 36.68);
  const conv = x => {
    const amt = Number(x[1] || 0);
    const rc = x[2] || 'NIO';
    if (rc === cur) return amt;
    return rc === 'USD' ? amt * rate : amt / rate;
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

