// Desxifra al vol els quaderns (fitxers .enc) amb la clau guardada en aquest navegador.
const BASE = new URL('./', self.registration.scope).pathname;
const QUADERNS = /^(montserrat|passeig-de-gracia|sagrada-familia|pedralbes)\/(.*)$/;
const TYPES = { html: 'text/html; charset=utf-8', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', json: 'application/json', pdf: 'application/pdf', css: 'text/css', js: 'text/javascript' };
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
function db() {
  return new Promise((ok, ko) => { const r = indexedDB.open('quaderns-clau', 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
}
async function idb(op, val) {
  const d = await db();
  return new Promise((ok, ko) => { const t = d.transaction('k', op === 'get' ? 'readonly' : 'readwrite'); const s = t.objectStore('k');
    const r = op === 'get' ? s.get('key') : op === 'del' ? s.delete('key') : s.put(val, 'key'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
}
function toLogin(req) {
  return req.mode === 'navigate' ? Response.redirect(BASE + '?entra', 302) : new Response('Cal la contrasenya', { status: 403 });
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || !u.pathname.startsWith(BASE)) return;
  const m = u.pathname.slice(BASE.length).match(QUADERNS);
  if (!m) return;
  let p = decodeURIComponent(m[2]);
  if (p === '' || p.endsWith('/')) p += 'index.html';
  if (!/\.[a-z0-9]+$/i.test(p)) return e.respondWith(Response.redirect(u.pathname + '/' + u.search + u.hash, 301));
  e.respondWith((async () => {
    const key = await idb('get');
    if (!key) return toLogin(e.request);
    const r = await fetch(BASE + m[1] + '/' + p + '.enc');
    if (!r.ok) return new Response('No trobat', { status: 404 });
    const buf = new Uint8Array(await r.arrayBuffer());
    try {
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.subarray(0, 12) }, key, buf.subarray(12));
      const ext = p.split('.').pop().toLowerCase();
      return new Response(plain, { headers: { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' } });
    } catch (err) { await idb('del'); return toLogin(e.request); }
  })());
});
