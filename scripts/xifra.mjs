// Xifra els quaderns per a la web pública (AES-GCM, clau derivada amb PBKDF2).
// Ús: node scripts/xifra.mjs   (llegeix la contrasenya de ../cuadernos-clau.txt o de CUADERNOS_CLAU)
import { webcrypto as wc, randomBytes, createHash } from 'node:crypto';
import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), '..');
const QUADERNS = {
  'montserrat': 'C:/Dev/Cuaderno-Montserrat/cuaderno_montserrat/web',
  'passeig-de-gracia': 'C:/Dev/Cuaderno-PasseigDeGracia/cuaderno_passeig/web',
  'sagrada-familia': 'C:/Dev/Cuaderno-SagradaFamilia/web',
  'pedralbes': 'C:/Dev/Cuaderno-Pedralbes/web',
};
const ITER = 310000;
const pw = (process.env.CUADERNOS_CLAU || fs.readFileSync(path.join(ROOT, '..', 'cuadernos-clau.txt'), 'utf8')).trim();
const kiPath = path.join(ROOT, 'keyinfo.json');
let ki = fs.existsSync(kiPath) ? JSON.parse(fs.readFileSync(kiPath, 'utf8')) : null;
async function derive(salt) {
  const base = await wc.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  return wc.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function enc(key, buf) {
  const iv = randomBytes(12);
  const ct = new Uint8Array(await wc.subtle.encrypt({ name: 'AES-GCM', iv }, key, buf));
  return Buffer.concat([iv, ct]);
}
let key;
if (ki) {
  key = await derive(Buffer.from(ki.salt, 'base64'));
  try { const c = Buffer.from(ki.check, 'base64'); await wc.subtle.decrypt({ name: 'AES-GCM', iv: c.subarray(0, 12) }, key, c.subarray(12)); }
  catch { ki = null; console.log('Contrasenya nova: es regenera la sal.'); }
}
if (!ki) {
  const salt = randomBytes(16); key = await derive(salt);
  ki = { salt: salt.toString('base64'), iter: ITER, check: (await enc(key, Buffer.from('quaderns-ok'))).toString('base64') };
  fs.writeFileSync(kiPath, JSON.stringify(ki, null, 1));
}
// manifest local (fora del repo): evita tornar a xifrar fitxers que no han canviat
const mfPath = path.join(ROOT, '..', 'cuadernos-manifest.json');
let mf = fs.existsSync(mfPath) && ki.salt === (JSON.parse(fs.readFileSync(mfPath, 'utf8')).salt) ? JSON.parse(fs.readFileSync(mfPath, 'utf8')) : { salt: ki.salt, files: {} };
const seen = new Set();
let total = 0, fets = 0;
for (const [name, src] of Object.entries(QUADERNS)) {
  const out = path.join(ROOT, name);
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  let n = 0;
  for (const f of walk(src)) {
    const rel = path.relative(src, f);
    const dst = path.join(out, rel + '.enc');
    const buf = fs.readFileSync(f), h = createHash('sha256').update(buf).digest('hex');
    const k = name + '/' + rel.replace(/\\/g, '/'); seen.add(path.resolve(dst));
    if (mf.files[k] !== h || !fs.existsSync(dst)) {
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.writeFileSync(dst, await enc(key, buf)); mf.files[k] = h; fets++;
    }
    n++;
  }
  total += n; console.log(name, n, 'fitxers');
}
// esborra .enc que ja no tenen original
for (const name of Object.keys(QUADERNS)) {
  const out = path.join(ROOT, name); if (!fs.existsSync(out)) continue;
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  for (const f of walk(out)) if (f.endsWith('.enc') && !seen.has(path.resolve(f))) { fs.rmSync(f); console.log('esborrat', path.relative(ROOT, f)); }
}
// pàgina pont: sense el service worker instal·lat, porta a la pàgina d'entrada
for (const name of Object.keys(QUADERNS))
  fs.writeFileSync(path.join(ROOT, name, 'index.html'), '<!DOCTYPE html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Quaderns</title><script>location.replace("../?torna="+encodeURIComponent(location.pathname.split("/").slice(-2,-1)[0]))</script>\n');
fs.writeFileSync(mfPath, JSON.stringify(mf));
console.log('Total', total, 'fitxers;', fets, 'xifrats de nou');
